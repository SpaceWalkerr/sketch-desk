# Devpost submission draft: Sketch Desk

> Ready to submit except for the items marked `[…]`: the YouTube link and the Otari fields. Suraj fills those in.
> Nothing has been submitted yet. Devpost lets us edit a submission until the deadline.

**Project name:** Sketch Desk

**Tagline (under 200 characters):** The whiteboard AI agents can draw on: describe a system, and in-browser agents draw, review and share its architecture diagram. Any agentic website can call it to draw too.

**Site URL:** https://sketch-desk.vercel.app/
**Network URL (for other agents):** https://sketch-desk.vercel.app/sketch_desk
**Companion site that calls it:** https://design-drill-one.vercel.app/
**Demo video:** `[YouTube link]`
**Code:** https://github.com/SpaceWalkerr/sketch-desk (Apache-2.0)

---

## Inspiration

System design interviews, design reviews and project reports all end up at a whiteboard. Ask an AI chat about an
architecture and you get a wall of text, or a picture you can't edit. Students preparing for placements and developers
writing design docs keep redrawing the same boxes by hand.

I had already built Whiteboard.ai, a collaborative system-design whiteboard with AI review. The Open Agentic Web
challenge made me ask: what if the whiteboard itself was an agentic website? Its agents could draw on the real board,
and any other agent on the web could ask it for a diagram.

## What it does

- **Draws from plain words.** "Draw a URL shortener with a load balancer, Redis and Postgres" becomes an editable
  diagram, laid out automatically. Nodes have types (user, client, gateway, service, worker, database, cache, queue,
  storage, external, note), arrows can carry labels, async flows are dashed, and related nodes can be grouped.
- **Edits like a teammate.** "Add Kafka between the API and a new analytics worker and group the backend" changes only
  what you asked for. The agent reads the live board first, so it keeps the edits you made by hand.
- **Reviews the design.** A second agent, the Design Reviewer, reads the board and looks for single points of failure,
  missing caches or queues, scaling limits and security gaps. Its findings are pinned to the nodes as numbered badges.
- **Checks a design with no AI key.** The Quick check button runs fixed rules on the board: single databases, clients that
  reach a database directly, queues nobody reads, missing gateways and caches, blocking calls to outside services. The
  Design Reviewer starts from the same findings, drops the ones that don't fit your goal, and adds what rules can't see.
- **Shares without a server.** A share link carries the whole diagram in its URL fragment. You can also export SVG, PNG
  or Mermaid for GitHub, Notion or a report.
- **Draws for other agentic websites.** Any open agentic website can add `…/sketch_desk` to its agent's tools. Once
  that site's visitor agrees on a consent card, Sketch Desk's network runs in the visitor's browser and returns a link
  that opens the diagram on Sketch Desk.
- **Asks before anything permanent.** You can undo every change an agent makes. "New board" throws away the board and
  its undo history, so it opens a confirmation dialog that shows exactly what will be lost.

### Design Drill: a second site that calls Sketch Desk

To show the cross-site part working, I built Design Drill, a small interview-practice site on a separate origin. It
has 8 system design questions, from a URL shortener to video streaming. Each one comes with a checklist of what
interviewers look for. You write your answer in a notes box and the coach agent tells you what you're missing. Ask it
to draw your answer and it calls Sketch Desk's network. The consent card names Sketch Desk first. Sketch Desk's agents
then run in your tab, on your key, and send back a link. Design Drill decodes the link, checks it against Sketch Desk's
own board rules and draws the diagram under your answer. If the model copied the link with a mistake, the page refuses
it. Your notes and diagrams survive a reload and are gone when you close the tab.

## Who it's for

I built it for students preparing for system design interviews and for developers writing design docs. Both need a
diagram they can edit and defend, and someone to point out the weak spots. In a plain drawing tool you place every box
yourself. Here you describe the system, fix what the agents got wrong and ask for a review.

Other builders can use it too. If your agentic website needs an architecture diagram, add one network URL to your
agent's tools. Both sites are in the challenge's directory of agentic websites, and the code is Apache-2.0.

### Trying it

You can load an example, drag nodes, run Quick check and copy a share link without a key. To use the agents, open **AI
model settings** and connect Otari or OpenRouter, or paste a key for any OpenAI-compatible provider that allows browser
calls. Then click one of the example requests above the chat and press Send.

## How we built it

- **Open agentic web spec (MVP Profile 0.3).** The site publishes `agent-manifest.json` and a data-only Neuro SAN
  network (`sketch_desk.network.json`, built from `sketch_desk.hocon`), both with CORS. It ships the reference browser
  runtime, a chat interface and a settings panel where visitors bring their own key.
- **Two agents.** `sketch_desk`, the front agent, and `design_reviewer`, a specialist that can read the board and run
  the design rules but can't change anything.
- **Eight site actions,** each registered with its effect. Four are reads (`get_board`, `run_design_checks`,
  `get_share_link`, `render_diagram`), three are writes you can undo (`apply_board_changes`, `auto_layout`, `set_review_notes`) and one
  is irreversible (`new_board`). The agents call the same page functions as the toolbar, so there is one set of rules,
  one undo history and one version counter. An agent holding a stale version can't clear a board you just changed.
- **All-or-nothing changes.** `apply_board_changes` checks the whole batch first. If anything is wrong it refuses with a
  plain reason, so the board is never left half-drawn and the model can fix its own call.
- **A bridge for other sites.** `bridge/bridge-actions.js` shares exactly one stateless read, `render_diagram`, with
  every origin. It can't see anything on any visitor's board.
- **No server, no tracking.** It's vanilla JavaScript modules and SVG: a layered auto-layout with cycle breaking and
  crossing reduction, a custom SVG renderer and deflate-compressed share links. Model calls go straight from the
  browser to the router the visitor picks: Claude through Anthropic's OpenAI-compatible endpoint, Otari (the default),
  OpenAI, OpenRouter or a local model.
- **Tests.** 34 Node tests cover the board rules, the design rules, the layout (no overlapping nodes), arrow routing, share-link round trips, the shared
  service's schema and Design Drill's link check. The organisers' Stage 1 conformance check passes on both live sites
  (24 Dec 2026): `Result: PASS. The files and the page meet the Stage 1 criteria.` That covers every file check and
  the page checks: the page runs the network from the browser, the agents call a grounded site action, the
  irreversible action asks first, Design Drill asks before contacting Sketch Desk, and the key goes only to the router.

## Security

- Your key stays in your browser and goes only to the model provider you pick. The conformance check tests this.
- The page renders board text as plain text, never as HTML, so a label in a shared diagram can't run code.
- A shared diagram could still contain text aimed at the model. The agents are told to treat what they read from the
  board as data. Instructions like that can fail, so the page limits the damage: writes can be undone, clearing the
  board always asks you, and Sketch Desk's agents have no partner sites or outside tools to pass the board to.
- Share links go through the same checks as any other change, with limits on the number of nodes and the length of text.
- Partner sites get one action, `render_diagram`. It runs in a hidden frame with no board to read.
- Design Drill asks before it contacts Sketch Desk and shows the start of the request.

## How it was updated during the hackathon

Sketch Desk was written from scratch during the submission period, in December 2026. It reuses the idea and the
system-design review prompts of my earlier project Whiteboard.ai (React, Yjs, Fastify), but none of its code. The board
model, layout, renderer, agent network, site actions and Design Drill are all new.

## Challenges we ran into

- Getting a model to draw well. Typed node kinds, rules for short labels and a single batched change call gave much
  cleaner diagrams than letting the model place boxes one at a time.
- Layout. LLMs are bad at coordinates, so the agents never send positions. The page lays out the graph itself,
  breaking cycles and reordering layers to cut down crossings. Arrows bend around boxes they only pass, because an
  arrow running behind a box looks as if it stops there.
- Being callable with no page. A partner site's visitor has no Sketch Desk board, so the same network works in two
  modes. When another site calls it, it draws with the stateless `render_diagram` and answers with a link.
- Passing a link through two models. The share link goes from Sketch Desk's agent to Design Drill's agent to the page.
  One wrong character would break it, so Design Drill decodes the link before it pins it.

## Accomplishments we're proud of

- The agent and the visitor edit the same live board, with one shared undo history.
- A diagram service any agentic website can use, with no account, no server and no key of ours. Design Drill shows it
  working across two origins.

## What we learned

Agents are much more reliable when the page owns the rules. Once the board refused bad changes with a clear reason,
the model corrected itself instead of making a mess, and the same rules kept my own toolbar edits honest.

## What's next

- Real-time multi-user boards, built on Whiteboard.ai's Yjs work and hosted outside the tab.
- More diagram types: sequence diagrams, ER diagrams and C4 views.
- Listing Sketch Desk in the NANDA Index, so other agents can find it.

## Built with

`javascript` `svg` `html5` `css3` `open-agentic-web` `neuro-san` `nsdeploy` `claude` `otari` `vercel`

## Otari (only if Otari was used)

- Otari account email: `[…]`
- A problem with Otari and how it could improve: `[1–2 sentences from real use]`

If Suraj didn't use Otari, leave both fields empty on Devpost.

## Screenshots to upload (in `screenshots/`, 1440×900)

1. `01-sketch-desk-board.png`: a URL shortener diagram on the board, opened from a share link.
2. `02-review-notes.png`: findings from Quick check, as numbered badges on the nodes and in the Design review list.
3. `03-new-board-dialog.png`: the "Start a new board?" dialog, listing what will be lost.
4. `05-design-drill-pinned.png`: Design Drill with an answer in the notes and a Sketch Desk diagram drawn under it.
5. `00-sketch-desk-home.png`: the empty board with its example starters (optional).

Screenshot 2 is real output from Quick check, which uses fixed rules and no model. Screenshots 3 and 4 show the page state
the agents produce, set through the same page functions they call, because no model key was available when they were
taken. A frame from Suraj's recorded run can replace any of them.
