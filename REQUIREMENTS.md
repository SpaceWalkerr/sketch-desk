# Open Agentic Web Challenge: requirements

Sources, read 21 Dec 2026:
- Devpost overview, rules and resources: https://cognizant-agenticweb.devpost.com/ (`/rules`, `/resources`)
- Spec repo (the "must read"): https://github.com/cognizant-ai-labs/agentic-web at commit `59efd72` (20 Dec 2026).
  The rules bind us to the spec **as published at the start of the Submission Period** (11 Nov 2026);
  the current draft is "MVP Profile 0.3, 18 Nov 2026". The repo says it changes often, so pull it again before building and before submitting.

## Key dates

| What | When |
| --- | --- |
| Submission deadline | **Mon 11 Jan 2027, 8:00 am PT = 16:00 UTC = 9:30 pm IST** |
| Judging | 11 Jan – 18 Jan 2027 |
| Winners announced | about 19 Jan 2027 |

Suraj is registered, solo. India is eligible (excluded: Brazil, Quebec, Russia, Crimea, Cuba, Iran, North Korea, OFAC-sanctioned places).

## Prizes

1st US$5,000 + $1,500 Otari credit · 2nd $3,000 + $750 · 3rd $2,000 + $500 (all + swag and promotion). One prize per submission.

## What to build

A **working open agentic website**, built with standard open web technologies, that **conforms to the open agentic web spec**
(`docs/worldwide_agentic_web_mvp_spec.md`). It must be public, run consistently in a current browser, and work as shown in the video and description.

The public site URL must contain:

1. A publicly accessible, conforming **`agent-manifest.json`** describing the agent network(s) and capabilities.
2. A **runtime** file that runs the agent network **in the browser** (the agents must run in the browser; they may use backend services).
3. An **interface** for users or agents to interact with the network (chat or otherwise).
4. *Optional:* an interface to configure LLMs and keys (BYOK).
5. The network should interact with the website, and optionally call and/or be called by other agentic websites.

### Spec essentials (what Stage 1 actually checks)

The judges run `node conformance/check_site.mjs --batch …` from the spec repo against every submitted URL. **Stage 1 is pass/fail on this check;**
only passing sites are scored. We should run the same script on our live URL and get `Result: PASS` before submitting.

| Area | Must pass |
| --- | --- |
| Site | URL leads to `agent-manifest.json`; **HTTPS** (http fails) |
| Manifest | JSON object; `networks[]` each with `name`, `front_man`, `hocon`; a router path that runs the network; `peer_policy`; **`Access-Control-Allow-Origin: *`** on the manifest, network file and any redirect |
| Network file (`<name>.network.json`) | Resolved Neuro SAN HOCON-as-JSON, data only (no `${…}`, no local paths); ≥1 agent with `instructions`; front agent exists; every `tools` entry resolvable (local agent, site action `website_*`, MCP descriptor, partner network URL, `links.json` name); `sly_data` allow rules name explicit fields (no `true`/`"*"`) |
| Grounding | Agents can call at least one grounded capability: a registered **site action**, an MCP server, a coded tool or a toolbox tool |
| Secrets | **No API key anywhere** in the published files or page scripts |
| Page check (headless Chrome) | P1 the page sends a model request with the agent's instructions **from the browser** to a router (a chat that runs on our own server **fails**); P3 an agent calls a grounded capability; P4 each irreversible action **asks the visitor first** and does nothing after "no"; P5 asks before contacting a partner site; P6 the visitor's key goes **only** to the model router |

Other spec MUSTs: bounded execution (depth, invocations, time), fail closed with visible errors, consent card naming the origin before any third-party contact,
private context (`sly_data`) deny-by-default across sites, peer networks run in the caller's browser on the caller's router, BYOK key stored only in the browser and deletable.

Practical route the organisers provide: copy the reference runtime from `skills/agentify-website/runtime/`, write a `.hocon` network,
register site actions, build with `scripts/build_network.mjs`, test with `scripts/check_partner.mjs` and `conformance/check_site.mjs`.
Examples: `examples/marrow_point_pizza_agentified/`, `guesthouse_agentified/`, `harbor_tours_agentified/`.

### Model / provider

- **Any LLM is allowed.** Inference must be called **from the browser runtime** (OpenAI-compatible router). Claude works directly: Anthropic's
  OpenAI-compatible endpoint `https://api.anthropic.com/v1` with BYOK; the runtime sends `anthropic-dangerous-direct-browser-access: true`
  (Suraj's Anthropic org must allow browser CORS calls; if not, use OpenRouter/LiteLLM for Claude).
- So the **Anthropic SDK on a Node server cannot be the agent loop** (P1 fails). A server may only offer grounded tools (MCP, site-owned APIs) or an optional same-origin BYOK forwarding proxy.
- The site may ship a default router (e.g. hosted Otari `https://api.otari.ai/api/v1`, `alibaba/qwen3.8-flash`) so visitors and the checker can run it; Otari credits were offered to the first 100 registrants.
- If we use **Otari**, the submission must give the Otari account email and one or two sentences on a problem faced with Otari and how it could improve.

## What to submit on Devpost

- [ ] Public URL of the open agentic website (HTTPS)
- [ ] Text description of features and functionality
- [ ] **YouTube video, under 2 minutes**, public, showing the project running **in a browser**, with **Suraj explaining it in his own voice (not AI-generated)**; no third-party trademarks or copyrighted music without permission
- [ ] One or more screenshots of the website
- [ ] If Otari is used: Otari account email + Otari feedback sentence
- [ ] Optional but encouraged: links to extra tools/services we built and shared (counts under Potential Impact)
- [ ] If reusing an existing project: explain how it was **significantly updated** after 11 Nov 2026
- [ ] All materials in English

Access must stay free and unrestricted for judges until 18 Jan 2027. Keep the host awake: a site that is **down at judging fails** (one re-check after 3 minutes).

## Judging (Stage 2, equally weighted; ties broken in this order)

1. **Technological Implementation**: how well built, how effectively it uses the open agentic web spec.
2. **Design**: a complete, coherent product experience, not just a technical proof of concept.
3. **Potential Impact**: a credible, specific case for a real problem and audience, and the demo actually solves it; plus tools/services shared with the community.
4. **Quality of the Idea**: creative, non-obvious use of an open agentic website; genuine understanding of the problem space.

Judges: Babak Hodjat (Cognizant), Ramesh Raskar (MIT NANDA), Risto Miikkulainen (UT Austin), Toto Bille (Mozilla.ai), Madisen Taylor (AI Commons).
Judges may judge only from the description, images and video, so the video carries a lot of weight.

## Other rules that matter

- New project, or an existing one **significantly updated** during the submission period (explain how).
- Must be Suraj's original work and solely owned; open-source use is fine if licences are followed and we build on top of it. The reference runtime in the spec repo is Apache-2.0: we may copy it, keeping its licence file and notices.
- Multiple submissions allowed if substantially different.
- Project ownership stays with the entrant; sponsor gets a licence to use it for judging and promotion.

## Competitive landscape

`docs/agentic_websites.md` already lists **218 sites** (21 Dec 2026). Heavily covered: trust/security/conformance auditors, directories and search,
travel and booking, procurement/negotiation arenas, consumer-rights calculators. To stand out we need a clear real audience, a polished product
experience and genuine cross-site use. Adding our site to that list by pull request is optional, and gives discoverability (ask Suraj first: it is publishing).

## Updates since the first reading

- 24 Dec 2026, spec repo `287d599`: again only `docs/agentic_websites.md` changed. No spec change, and the runtime
  copies match upstream. No new Devpost update.
- 23 Dec 2026, spec repo `6d14439`: only `docs/agentic_websites.md` changed since `a54a1e4`. No spec change.
- Dec 17 office hour FAQ (Devpost updates): Stage 1 checks only the submitted URL. Explain in the submission what each
  partner site does. Judges read the form first, then the video, then the site, and can search entries by keyword.
  Security and injection resistance "matter a lot", so describe the approach. Entries are grouped by use case, and
  unique ones earn extra points. Judges bring their own key for any OpenAI-compatible endpoint.
- The FAQ allows a voice-over tool, but says the official rules apply where they differ. The rules ask for the
  entrant's own voice, so keep to that.
- A no-key demo mode is allowed, but it must run the agent network instructions through the manifest's base URL.
  Quick check is not that: it is a page feature with fixed rules, and we describe it that way.

## Support

Spec issues and discussions on the GitHub repo; Devpost Discussions tab; Slack invite on the Resources page.
