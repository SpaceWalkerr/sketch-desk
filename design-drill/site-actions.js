// Registers Design Drill's operations with the agent runtime. agent-manifest.json loads
// this module through "actions.module". Each action wraps a method of App.page, so the
// coach and the page's own controls share one set of rules.
import { App } from "./js/app.js";
import { QUESTION_IDS, LINK_PREFIX } from "./js/drill.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_drill_state",
      description: "Read the open practice question (prompt, scale, the checklist of what interviewers look for), the visitor's notes for it, the diagram pinned to it, if any, and the list of all questions. Call it at the start of every turn: the visitor types notes and switches questions on the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });
    actions.register({
      name: "pick_question",
      description: "Open another practice question on the page, by id from website_get_drill_state. Notes and diagrams stay with their own question, so the visitor can switch back.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", enum: QUESTION_IDS, description: "Question id." },
        },
      },
      execute: (args) => App.page.pickQuestion(args.id),
    });
    actions.register({
      name: "pin_diagram",
      description: `Pin a diagram that Sketch Desk drew to the open question, so the visitor can open it from the page. Pass the share link from Sketch Desk's answer exactly as it was given: it starts with ${LINK_PREFIX}. The page decodes the link and refuses one that does not open a diagram. Earlier diagrams stay listed.`,
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: { type: "string", minLength: LINK_PREFIX.length + 8, maxLength: 12000, description: "The Sketch Desk share link, copied exactly." },
        },
      },
      execute: (args) => App.page.pinDiagram(args.url),
    });
  }
}

export const registerActions = SiteActions.registerActions;
