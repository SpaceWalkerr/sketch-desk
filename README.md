# Sketch Desk

**Live: https://sketch-desk.vercel.app/** · network URL for other agents: `https://sketch-desk.vercel.app/sketch_desk`

**The whiteboard AI agents can draw on.** Describe a system in plain words, and Sketch Desk's agents draw its
architecture on a live board, review it for single points of failure and missing pieces, and hand you a share
link. You can drag, edit and export the diagram yourself. Other agentic websites can call Sketch Desk to draw
diagrams for their own visitors.

Sketch Desk is an **open agentic website** built for the
[Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It follows the
[Minimum Viable Specification for a Worldwide Agentic Web](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
(MVP Profile 0.3).

- The agents run **in the visitor's browser**, using the open agentic web browser runtime.
- The visitor chooses the AI provider and key (Claude, OpenAI, Otari, OpenRouter, a local model and others). Sketch Desk has
  no server and never sees the key.
- The diagram is a real board, not a picture. The agents change it through the same functions as the toolbar, so
  every change can be undone.
- A share link carries the whole diagram in its `#fragment`, so nothing is uploaded.

## What's in it

| Path | What it is |
| --- | --- |
| `site/index.html`, `site/styles.css` | The page: the board, its toolbar, the inspector, the review list and the assistant |
| `site/js/board.js` | The board model and every rule (ids, kinds, limits, all-or-nothing batches, review notes, Mermaid export) |
| `site/js/layout.js` | The layered auto-layout (left to right or top to bottom) |
| `site/js/route.js` | Where arrows run: they bend around boxes in their way |
| `site/js/render.js` | The SVG renderer, also used for SVG and PNG export |
| `site/js/share.js` | Share links: the diagram is deflated and base64url-encoded into the link's `#b=` fragment |
| `site/js/diagram-service.js` | The stateless `render_diagram` service that partner sites call |
| `site/js/checks.js` | The fixed design rules behind Quick check and the reviewer agent (no AI) |
| `site/js/draft.js` | Keeps the board through a reload, in the tab's `sessionStorage` |
| `site/js/app.js` | The page object, `App.page`, which the toolbar and the agents both call |
| `site/site-actions.js` | Registers the 8 site actions the agents use (`website_*` tools) |
| `site/site.js` | Boots the runtime and shows the confirmation dialog for `new_board` |
| `site/sketch_desk.hocon` | **The agent network** (source). The build turns it into `sketch_desk.network.json` |
| `site/agent-manifest.json` | The public manifest: networks, default router, peer policy, actions |
| `site/bridge/bridge-actions.js` | The one read shared with every other agentic site: `render_diagram` |
| `site/runtime/` | The open agentic web browser runtime, copied unchanged (Apache-2.0, see `site/runtime/LICENSE.txt`) |
| `design-drill/` | Design Drill, the companion site on a second origin that calls Sketch Desk (see "Linked site") |
| `tests/` | Node tests for the board, layout, share links, diagram service, design rules, reload draft and Design Drill |
| `REQUIREMENTS.md` | The challenge's requirements and what Stage 1 checks |
| `SUBMISSION.md`, `VIDEO_SCRIPT.md` | The Devpost write-up draft and the demo video script |

## The agent network

`sketch_desk` has two agents:

| Agent | Job | Tools |
| --- | --- | --- |
| `sketch_desk` (front agent) | Talks to the visitor, then draws, changes, lays out, shares and clears the board | `website_get_board`, `website_apply_board_changes`, `website_auto_layout`, `website_set_review_notes`, `website_get_share_link`, `website_render_diagram`, `website_new_board`, `design_reviewer` |
| `design_reviewer` | Reads the live board and returns up to 8 findings: risks, suggestions and strengths | `website_get_board`, `website_run_design_checks` |

The site actions are:

| Action | Effect | What it does |
| --- | --- | --- |
| `get_board` | read | The title, version, nodes, arrows, groups and review notes |
| `apply_board_changes` | write | One all-or-nothing batch: title, direction, add, update or remove nodes and arrows, then layout |
| `auto_layout` | write | Lays the board out left to right or top to bottom |
| `set_review_notes` | write | Pins numbered review notes to nodes |
| `run_design_checks` | read | Runs the fixed design rules on the board and returns up to 8 findings. It pins nothing |
| `get_share_link` | read | A share link and Mermaid text for the board |
| `render_diagram` | read | Nodes and arrows in, a share link and Mermaid text out. It changes no board. It is also shared with other sites |
| `new_board` | **irreversible** | Clears the board **and its undo history**. The page asks the visitor first, showing what will be lost |

Writes run straight away, as the reference runtime does. Each one can be undone on the page (Undo, or Ctrl+Z).

### Calling Sketch Desk from another agentic website

Add the network URL to your agent's `tools` and Sketch Desk's origin to your `allowed_peers`:

```json
"tools": ["https://<sketch-desk-host>/sketch_desk"]
```

After your visitor allows it on the consent card, Sketch Desk's network runs in your visitor's browser, on their
model. It gets no board and no page: only the shared `render_diagram` read, which runs in a hidden frame on Sketch
Desk's origin. It answers with a link that opens the diagram on Sketch Desk, plus Mermaid text.

## Linked site: Design Drill (a second origin that calls Sketch Desk)

**Live: https://design-drill-one.vercel.app/** · source: `design-drill/`

Design Drill is a small system-design interview practice site. It has 8 practice questions, each with a checklist of
what interviewers look for, a notes box and a coach agent (`drill_coach`). The coach compares the visitor's notes with
the checklist, and when the visitor asks it to draw the answer, it calls Sketch Desk's network,
`https://sketch-desk.vercel.app/sketch_desk`, as a partner tool.

- **Consent card.** Before anything reaches Sketch Desk, the runtime shows a card naming "Sketch Desk" and its host, with
  the first 140 characters of the request. **Always allow** skips the card for that host until the page is reloaded.
- **What a request contains.** The diagram's title, its components and its arrows, in one or two sentences. The coach
  is told never to put names, emails or other personal details in it. The runtime does not filter the request, so the
  visitor checks it on the card.
- **Where it runs.** Sketch Desk's network runs in Design Drill's tab, on the visitor's key, with only the one read
  Sketch Desk's bridge shares (`render_diagram`, in a hidden frame on Sketch Desk's origin). A call costs more than the
  card's token estimate.
- **What comes back.** A share link that opens the diagram on Sketch Desk. The coach pins it to the question with
  `pin_diagram`. The page decodes the link first and refuses one that does not open a diagram, so a link the model
  copied with a mistake is never pinned. It then draws the diagram on the page from the link itself, with copies of
  Sketch Desk's board, layout, routing and renderer modules in `design-drill/js/sketch-desk/`. After changing the
  originals, run `npm run copy:sketch`; a test fails when the copies differ.
- **Reload.** Notes and diagrams stay in the tab's `sessionStorage`. Links are checked again when they come back.
- **Its actions:** `get_drill_state` (read), `pick_question` and `pin_diagram` (writes the visitor can undo: switch back,
  or Remove). It has no irreversible action. Its bridge shares nothing.
- **Build and deploy.** `npm run build:drill` regenerates its network and discovery files. It is the Vercel project
  `design-drill`, with Root Directory `design-drill`, so pushes to `main` deploy it from Git.
- The judges' Stage 1 check passes on it too (24 Dec 2026), including P5: the page asks before it contacts a partner.

## Run it locally

You need Node.js 22 or newer, and Python 3 or any static file server.

```bash
npm test
```

```bash
python3 -m http.server 8090 --directory site
```

Then open http://127.0.0.1:8090/. The board works without a key. To use the agents, open **⚙ AI model settings** under
the chat, pick a provider and paste your key. On `localhost` the runtime also keeps the key in a cookie that other local
pages can read, so use a key with a low spending limit, and press **Delete setup** when you are done.

- **Claude:** choose Anthropic, or set the provider URL to `https://api.anthropic.com/v1` and the model, such as
  `claude-sonnet-5-5`. The runtime sends Anthropic's browser-access header. If your Anthropic organisation refuses
  browser calls, use Claude through OpenRouter instead.
- **Otari:** the site's default router, `https://api.otari.ai/api/v1`, with the model `alibaba/qwen3.8-flash`.

`python3 -m http.server` sends no CORS headers, so other sites can't call a local copy. To test that, serve it with the
skill's `serve_site.mjs` from the spec repo (see below).

## Build and check the agent files

The npm scripts below expect `AGENTIC_WEB` to point at a checkout of the spec repo
(`git clone https://github.com/cognizant-ai-labs/agentic-web`):

```bash
export AGENTIC_WEB=~/code/agentic-web
```

```bash
npm run build:network
```

```bash
npm run serve
```

```bash
npm run conformance:local
```

`npm run build:network-check` only reports problems. `npm run serve` serves `site/` with the CORS headers partner sites need.
`npm run conformance:local` runs the judges' check against that local server (it needs Chrome).

Last result (24 Dec 2026, spec repo `287d599`): **`Result: PASS`** on the local build, on https://sketch-desk.vercel.app/ and on https://design-drill-one.vercel.app/ (every check passes there, HTTPS included). S2 warned only because the local
server uses http, and the real-model request was skipped because no `CONFORMANCE_OTARI_API_KEY` was set.

The same commands, spelled out:

The published network file, the action bridge and the discovery files are generated from `sketch_desk.hocon` and
`agent-manifest.json` by the organisers' build script, in a checkout of the
[spec repo](https://github.com/cognizant-ai-labs/agentic-web):

```bash
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs site/sketch_desk.hocon --manifest site/agent-manifest.json
```

It writes `site/sketch_desk.network.json`, `site/agent-mcp.json`, `site/.well-known/nsdeploy.json`,
`site/.well-known/nsdeploy-agent.json`, `site/bridge/action-bridge.html` and `site/bridge/agent-manifest.json`. Do not
edit those by hand. Re-run it after every change to the `.hocon` or the manifest. Add `--check` to only report problems.

Then run the same Stage 1 check the judges run, against the deployed HTTPS URL:

```bash
node <agentic-web>/conformance/check_site.mjs https://<your-deployment>/
```

It needs Chrome. It ends with `Result: PASS` or `Result: FAIL`. To include its one real model request, set
`CONFORMANCE_OTARI_API_KEY` to a separate, low-limit key (see the spec repo's `conformance/README.md`).

## Deploy

It is a static site with no build step.

- **Vercel** (deployed as project `sketch-desk`): run `npx vercel deploy --prod`. `vercel.json` serves `site/` and sets the headers the spec needs: `Access-Control-Allow-Origin: *` on the
  public agent files, and the sandbox worker's CSP.
- **Netlify or Cloudflare Pages:** publish `site/`. The `site/_headers` file sets the same headers.

After deploying, check that `https://<host>/agent-manifest.json` answers with `Access-Control-Allow-Origin: *`, then run
the conformance check.

## Limits

- The design rules see only node kinds, arrows and a few words in database labels. They are a starting point, not a full review.
- Static hosting only, with the reference runtime copied unchanged.
- `write` actions run without asking first, as in the reference runtime. Every one can be undone on the page.
- The board lives in the tab. A reload keeps the board but not its undo history, and closing the tab
  clears it: use a share link to keep it. Share links over about 12,000
  characters are refused (export SVG or PNG instead).
- The LLM provider must allow browser (CORS) calls.
- The network file, including the agents' instructions, is public by design.

## Licence

Apache-2.0. The runtime in `site/runtime/` is the open agentic web reference runtime (Apache-2.0), unchanged.
