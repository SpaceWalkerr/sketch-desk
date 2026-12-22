// The stateless diagram service: nodes and arrows in, a share link and Mermaid text out.
// The page's own action and the action bridge (for partner sites) both use it. It reads
// and changes no page, so it is safe to share with every site.
import { Board, LIMITS } from "./board.js";
import { Share } from "./share.js";

export class DiagramService {
  /**
   * Turn a described diagram into a share link that opens it on Sketch Desk.
   *
   * :param args: {title, direction?, nodes: [{id, label, kind?, group?}], edges?: [{from, to, label?, style?}]}.
   * :param pageUrl: The address of Sketch Desk's page.
   * :return: A promise of {ok: true, share_url, mermaid, counts} or {ok: false, reason}.
   */
  static async render(args, pageUrl) {
    const made = Board.fromData({
      title: args.title,
      direction: args.direction,
      nodes: (args.nodes || []).map((n) => ({ ...n, x: undefined, y: undefined })),
      edges: args.edges || [],
    });
    if (!made.ok) {
      return made;
    }
    const board = made.board;
    const link = await Share.link(board.toData(), pageUrl);
    if (!link.ok) {
      return link;
    }
    return {
      ok: true,
      title: board.title,
      share_url: link.url,
      mermaid: board.toMermaid(),
      counts: { nodes: board.nodes.length, edges: board.edges.length },
      note: "Opening share_url shows the diagram on Sketch Desk, where the visitor can edit, review and export it.",
    };
  }

  /**
   * The input schema of render_diagram, shared by the page action and the bridge.
   */
  static inputSchema(kindIds) {
    return {
      type: "object",
      additionalProperties: false,
      required: ["title", "nodes"],
      properties: {
        title: { type: "string", minLength: 1, maxLength: LIMITS.title, description: "A short title for the diagram." },
        direction: { type: "string", enum: ["LR", "TB"], description: "LR: arrows flow left to right (default). TB: top to bottom." },
        nodes: {
          type: "array",
          minItems: 1,
          maxItems: LIMITS.nodes,
          description: "The boxes of the diagram.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "label"],
            properties: {
              id: { type: "string", minLength: 1, maxLength: LIMITS.id, description: "Short unique id: lowercase letter first, then a-z, 0-9, _ or -." },
              label: { type: "string", minLength: 1, maxLength: LIMITS.label, description: "Text shown in the box." },
              kind: { type: "string", enum: kindIds, description: "The shape: user, client, gateway, service, worker, database, cache, queue, storage, external or note. Default service." },
              group: { type: "string", maxLength: LIMITS.group, description: "Optional group drawn as a dashed box around its nodes, such as Backend or VPC." },
            },
          },
        },
        edges: {
          type: "array",
          maxItems: LIMITS.edges,
          description: "The arrows, by node id.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["from", "to"],
            properties: {
              from: { type: "string", maxLength: LIMITS.id, description: "Id of the node the arrow starts at." },
              to: { type: "string", maxLength: LIMITS.id, description: "Id of the node the arrow points to." },
              label: { type: "string", maxLength: LIMITS.edgeLabel, description: "Optional short label, such as HTTPS or publishes." },
              style: { type: "string", enum: ["solid", "dashed"], description: "dashed for async, optional or reply flows. Default solid." },
            },
          },
        },
      },
    };
  }
}
