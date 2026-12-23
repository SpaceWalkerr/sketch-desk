// Registers Sketch Desk's board operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>. Each action wraps a
// method of App.page, the same one the toolbar uses, so there is one set of rules.
import { App } from "./js/app.js";
import { KIND_IDS, LIMITS, SEVERITIES } from "./js/board.js";
import { DiagramService } from "./js/diagram-service.js";

const ID = { type: "string", minLength: 1, maxLength: LIMITS.id };

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getBoard());
    actions.register(SiteActions.applyBoardChanges());
    actions.register(SiteActions.autoLayout());
    actions.register(SiteActions.setReviewNotes());
    actions.register(SiteActions.runDesignChecks());
    actions.register(SiteActions.getShareLink());
    actions.register(SiteActions.renderDiagram());
    actions.register(SiteActions.newBoard());
  }

  static getBoard() {
    return {
      name: "get_board",
      description: "Read the live board: its title, version, layout direction, every node (id, label, kind, group, arrows in and out), every arrow, the groups and the review notes, plus the node the visitor selected. Call it at the start of every turn that changes or discusses the board: the visitor also edits it by hand. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static applyBoardChanges() {
    const nodeProps = {
      label: { type: "string", minLength: 1, maxLength: LIMITS.label, description: "Text shown in the box. Short: 1 to 4 words, such as 'Orders DB'." },
      kind: { type: "string", enum: KIND_IDS, description: "Shape: user, client (web or mobile app), gateway (load balancer, API gateway, CDN), service, worker (background job), database, cache, queue (queue, stream, pub/sub), storage (files, buckets), external (third-party API), note (a remark)." },
      group: { type: "string", maxLength: LIMITS.group, description: "Optional group, drawn as a dashed box: such as Backend, VPC, Data, Region A. Empty string removes the group." },
    };
    return {
      name: "apply_board_changes",
      description: "Change the visible board in one step: set the title or direction, add, update or remove nodes, add or remove arrows. Everything is checked first: if any part is wrong, nothing changes and result.reason says why. Removing a node removes its arrows. New nodes are laid out automatically. The visitor can undo it on the page. Call it only when the visitor asks for a drawing or a change. Draw a whole diagram in one call. Returns the new board and version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string", minLength: 1, maxLength: LIMITS.title, description: "New diagram title." },
          direction: { type: "string", enum: ["LR", "TB"], description: "LR: flow left to right. TB: top to bottom. Changing it re-lays the board." },
          add_nodes: {
            type: "array", maxItems: LIMITS.nodes,
            items: { type: "object", additionalProperties: false, required: ["id", "label", "kind"], properties: { id: { ...ID, description: "New unique id: lowercase letter first, then a-z, 0-9, _ or -." }, ...nodeProps } },
          },
          update_nodes: {
            type: "array", maxItems: LIMITS.nodes,
            items: { type: "object", additionalProperties: false, required: ["id"], properties: { id: { ...ID, description: "Id of an existing node from website_get_board." }, ...nodeProps } },
          },
          remove_nodes: { type: "array", maxItems: LIMITS.nodes, items: { ...ID, description: "Id of a node to remove." } },
          add_edges: {
            type: "array", maxItems: LIMITS.edges,
            items: {
              type: "object", additionalProperties: false, required: ["from", "to"],
              properties: {
                from: { ...ID, description: "Id of the node the arrow starts at." },
                to: { ...ID, description: "Id of the node the arrow points to." },
                label: { type: "string", maxLength: LIMITS.edgeLabel, description: "Optional 1 to 3 word label, such as HTTPS, reads, publishes." },
                style: { type: "string", enum: ["solid", "dashed"], description: "dashed for async, optional or reply flows." },
              },
            },
          },
          remove_edges: {
            type: "array", maxItems: LIMITS.edges,
            items: { type: "object", additionalProperties: false, required: ["from", "to"], properties: { from: ID, to: ID } },
          },
          layout: { type: "boolean", description: "Lay the whole board out again. Default: true when nodes are added or the direction changes, false otherwise." },
        },
      },
      execute: (args) => {
        const result = App.page.applyBoardChanges(args);
        if (result.ok) {
          App.page.say("The assistant changed the board. Undo puts it back.");
        }
        return result;
      },
    };
  }

  static autoLayout() {
    return {
      name: "auto_layout",
      description: "Tidy the whole board with automatic layout, left to right (LR) or top to bottom (TB). The visitor can undo it. Call it only when the visitor asks to tidy, re-arrange or change direction.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["direction"],
        properties: { direction: { type: "string", enum: ["LR", "TB"], description: "LR or TB." } },
      },
      execute: (args) => App.page.autoLayout(args.direction),
    };
  }

  static setReviewNotes() {
    return {
      name: "set_review_notes",
      description: "Pin design review notes to the board, replacing any earlier ones. Each note is a risk, a suggestion or a strength, optionally about one node (it gets a numbered badge). The visitor can undo it. Call it after design_reviewer answers, with its findings, or when the visitor asks to clear notes (an empty list).",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["notes"],
        properties: {
          notes: {
            type: "array", maxItems: LIMITS.notes,
            items: {
              type: "object", additionalProperties: false, required: ["severity", "text"],
              properties: {
                node: { ...ID, description: "Id of the node the note is about, from website_get_board. Leave out for the whole design." },
                severity: { type: "string", enum: SEVERITIES, description: "risk, suggestion or strength." },
                text: { type: "string", minLength: 1, maxLength: LIMITS.noteText, description: "One or two plain sentences: the problem and the fix." },
              },
            },
          },
        },
      },
      execute: (args) => App.page.setReviewNotes(args.notes),
    };
  }

  static runDesignChecks() {
    return {
      name: "run_design_checks",
      description: "Check the live board against fixed system design rules: single databases, clients reaching a database directly, queues nobody reads, missing gateway or cache, blocking calls to outside services, shared databases and unconnected nodes. Returns up to 8 findings, each with its rule, severity, node id and text. The rules see only node kinds and arrows, not the visitor's goal. Pins nothing and changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.runDesignChecks(),
    };
  }

  static getShareLink() {
    return {
      name: "get_share_link",
      description: "Make a link that opens the current board on Sketch Desk for anyone, plus the board as Mermaid text. The whole diagram is inside the link; nothing is uploaded. Changes nothing. Call it when the visitor asks to share, send or export the diagram.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getShareLink(),
    };
  }

  static renderDiagram() {
    return {
      name: "render_diagram",
      description: "Turn a diagram you describe (nodes and arrows) into a link that opens it on Sketch Desk, plus Mermaid text. It does not change any board and reads no page. Use it when you have no website_apply_board_changes tool, which means another site called you: then this is how you draw.",
      effect: "read",
      inputSchema: DiagramService.inputSchema(KIND_IDS),
      execute: (args) => App.page.renderDiagram(args),
    };
  }

  static newBoard() {
    return {
      name: "new_board",
      description: "Start a new, empty board. It discards the current board AND its undo history, so it cannot be undone. In the turn you call it, first call website_get_board and pass its version. The browser asks the visitor to confirm. Call it only when the visitor asks for a new or blank board, never to redraw: to redraw, remove nodes with website_apply_board_changes instead.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["expectedVersion"],
        properties: {
          expectedVersion: { type: "integer", minimum: 0, description: "The version from website_get_board in this turn, or from a change made after that read." },
          title: { type: "string", minLength: 1, maxLength: LIMITS.title, description: "Optional title for the new board." },
        },
      },
      execute: (args) => App.page.newBoard(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
