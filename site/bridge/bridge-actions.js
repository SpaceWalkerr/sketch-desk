// The actions Sketch Desk shares with other agent sites, through its action bridge.
// When another site's assistant calls the sketch_desk network, the bridge loads this
// module in a hidden frame on Sketch Desk's origin, which has no page and no board.
// It shares one read: render_diagram, which turns described nodes and arrows into a
// share link and Mermaid text. It reads nothing from any visitor's board, so it is
// shared with every site ("*").
import { KIND_IDS } from "../js/board.js";
import { DiagramService } from "../js/diagram-service.js";

class BridgeActions {
  /**
   * Every site on the web: render_diagram returns only what the caller sent, as a link.
   */
  static EVERY_SITE = ["*"];

  /**
   * Sketch Desk's page, which opens share links.
   */
  static PAGE = new URL("../", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.renderDiagramAction());
  }

  static renderDiagramAction() {
    return {
      // Same name and input as the page's own action, so the network's instructions fit both.
      name: "render_diagram",
      description: "Turn a diagram you describe (nodes and arrows) into a link that opens it on Sketch Desk, plus Mermaid text. It does not change any board and reads no page. Use it when you have no website_apply_board_changes tool, which means another site called you: then this is how you draw.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: DiagramService.inputSchema(KIND_IDS),
      execute: (args) => DiagramService.render(args, BridgeActions.PAGE),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
