# Devpost submission draft: Sketch Desk

> Draft for Suraj to edit. Fill in every `[…]` before submitting. Nothing has been submitted.

**Project name:** Sketch Desk

**Tagline (under 200 characters):** The whiteboard AI agents can draw on: describe a system, and in-browser agents draw, review and share its architecture diagram. Any agentic website can call it to draw too.

**Site URL:** https://sketch-desk.vercel.app/
**Network URL (for other agents):** https://sketch-desk.vercel.app/sketch_desk
**Demo video:** `[YouTube link]`
**Code:** https://github.com/SpaceWalkerr/sketch-desk

---

## Inspiration

Every system design interview, design review and project report ends up at a whiteboard. AI chat can explain an
architecture, but it answers with a wall of text or a picture you can't edit. Students preparing for placements and
developers writing design docs keep redrawing the same boxes by hand.

I had built Whiteboard.ai, a collaborative system-design whiteboard with AI review. The Open Agentic Web asked a
better question: what if the whiteboard itself was an agentic website? Its agents could draw on the real board, and any
other agent on the web could ask it for a diagram.

## What it does

- **Draws from plain words.** "Draw a URL shortener with a load balancer, Redis and Postgres" becomes a real, editable
  diagram: typed nodes (user, client, gateway, service, worker, database, cache, queue, storage, external, note), labelled
  arrows, dashed async flows and groups. It is laid out automatically.
- **Edits like a teammate.** "Add Kafka between the API and a new analytics worker and group the backend" changes only
  what was asked. The agent reads the live board first, so it also sees the visitor's own edits.
- **Reviews the design.** A second agent, the Design Reviewer, reads the board and finds single points of failure,
  missing caches or queues, scaling limits and security gaps. Its findings are pinned to the nodes as numbered badges.
- **Shares without a server.** A share link carries the whole diagram in its URL fragment. There is also SVG, PNG and
  Mermaid export, for GitHub, Notion or a report.
- **Works for other agentic websites.** Any open agentic website can add `…/sketch_desk` to its agent's tools. After
  its visitor agrees on a consent card, Sketch Desk's network runs in that visitor's browser and returns a link that
  opens the diagram on Sketch Desk.
- **Asks before anything permanent.** Every agent change can be undone. "New board", which throws away the board and
  its undo history, opens a confirmation dialog showing exactly what will be lost.

## How we built it

- **Open agentic web spec (MVP Profile 0.3).** The site publishes `agent-manifest.json` and a data-only Neuro SAN
  network (`sketch_desk.network.json`, built from `sketch_desk.hocon`), both with CORS. It ships the reference browser
  runtime, a chat interface and a BYOK settings panel.
- **Two agents.** `sketch_desk`, the front agent, and `design_reviewer`, a specialist that cannot change the board.
- **Seven site actions,** registered with their effects: reads (`get_board`, `get_share_link`, `render_diagram`),
  undoable writes (`apply_board_changes`, `auto_layout`, `set_review_notes`) and one irreversible action (`new_board`).
  The agents call the same page functions as the toolbar, so there is one set of rules, one undo history and one
  version counter. A stale version can't clear a board the visitor just changed.
- **All-or-nothing changes.** `apply_board_changes` checks a whole batch first and refuses with a plain reason, so a
  half-applied diagram never happens and the model can fix its own call.
- **Bridge for other sites.** `bridge/bridge-actions.js` shares exactly one stateless read, `render_diagram`, with
  every origin. It sees nothing from any visitor's board.
- **No server, no tracking.** Vanilla JavaScript modules and SVG: a layered auto-layout with cycle breaking and
  crossing reduction, a custom SVG renderer and deflate-compressed share links. Inference goes from the browser to the
  router the visitor picks: Claude through Anthropic's OpenAI-compatible endpoint, Otari (the default), OpenAI,
  OpenRouter or a local model.
- **Tests.** Node tests cover the board rules, the layout (no overlaps), share-link round trips and the shared
  service's schema. The organisers' Stage 1 conformance check passes: every file check, plus the page checks (the page runs the network from the browser, the agents call a grounded site action, the irreversible action asks first, and the key goes only to the router). On the live site (22 Dec 2026): `Result: PASS. The files and the page meet the Stage 1 criteria.`

## How it was updated during the hackathon

`[Pick one:]` Sketch Desk was written from scratch during the submission period (from December 2026). It reuses the
idea and the system-design review prompts of my earlier project Whiteboard.ai (React, Yjs, Fastify), but none of its
code: the board model, layout, renderer, agent network and actions are all new.

## Challenges we ran into

- Making a model draw well. Typed node kinds, short-label rules and a single batched change call gave much cleaner
  diagrams than letting the model place boxes one at a time.
- Layout. LLMs are bad at coordinates, so the agents never send positions. The page lays out the graph itself,
  breaking cycles and reordering layers to cut crossings.
- Being callable with no page. A partner site's visitor has no Sketch Desk board, so the same network has to work in
  two modes. When it is called by another site, it draws with the stateless `render_diagram` and answers with a link.

## Accomplishments we're proud of

- The agent and the visitor edit the same live board, with one shared undo history.
- A diagram service that any agentic website can use, with no account, no server and no key of ours.

## What we learned

`[1–2 lines in Suraj's own words.]`

## What's next

- Real-time multi-user boards (from Whiteboard.ai's Yjs work), hosted outside the tab.
- More diagram types: sequence diagrams, ER diagrams and C4 views.
- Listing Sketch Desk in the agentic websites directory and the NANDA Index, so other agents can find it.

## Built with

`javascript` `svg` `html5` `css3` `open-agentic-web` `neuro-san` `nsdeploy` `claude` `otari` `vercel`

## Otari (only if Otari was used)

- Otari account email: `[…]`
- A problem with Otari and how it could improve: `[1–2 sentences from real use]`

## Screenshots to upload

1. A full board with the chat beside it, just after "Draw a URL shortener…".
2. The review: numbered badges on nodes and the Design review list.
3. The "Start a new board?" confirmation dialog.
4. The share link opened in a fresh tab.
5. Another agentic site's chat with the consent card naming Sketch Desk, and its returned link (if recorded).
