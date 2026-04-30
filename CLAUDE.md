# claude.md

this file provides guidance to claude code (claude.ai/code) when working with code in this repository.

## commands

| command          | purpose                                            |
| ---------------- | -------------------------------------------------- |
| `bun run dev`    | start local dev server at http://localhost:5173    |
| `bun run deploy` | build and deploy to cloudflare workers             |
| `bun run lint`   | run oxlint on src/                                 |
| `bun run format` | auto-format with oxfmt                             |
| `bun run check`  | format check + lint + typescript typecheck         |
| `bun run types`  | regenerate `env.d.ts` from wrangler.jsonc bindings |

run `bun run types` after changing any bindings in `wrangler.jsonc`.

no test suite is configured in this starter.

## architecture

this is a cloudflare workers ai chat application using an **orchestrator + specialist** multi-agent pattern.

### request flow

```
browser (app.tsx)
    │  websocket  /agents/*
    ▼
chatagent  — orchestrator, user-facing (durable object + sqlite)
    │
    │  this.subagent(codeagent, 'main')  ← internal rpc via do stub
    ▼
codeagent  — specialist, never speaks to the browser directly
    │
    ▼
workers ai (kimi-k2.5)
```

all `/agents/*` and `/oauth/*` requests go to the worker first; everything else is served as static spa assets. `routeagentrequest` in `src/server.ts` dispatches websocket upgrades to the correct durable object by matching the url path `/agents/{class-name}/{instance-name}`.

### chatagent (`src/server.ts`)

extends `aichatagent` from `@cloudflare/ai-chat`. persists messages, schedules, and mcp server state in sqlite. key entry points:

- `onchatmessage` — streams a response via `streamtext`. prunes old tool calls and decodes data uris before sending to the model.
- `executetask` — fires on schedule; uses `this.broadcast()` (not `savemessages()`) to notify clients without injecting into chat history.
- `addserver` / `removeserver` — `@callable()` rpc methods the browser calls to manage mcp connections.

**tool patterns** (all defined in `onchatmessage`):

| pattern              | how                                                | example                                                  |
| -------------------- | -------------------------------------------------- | -------------------------------------------------------- |
| server-side auto     | `execute` present                                  | `getweather`                                             |
| client-side          | no `execute`, browser handles via `ontoolcall`     | `getusertimezone`                                        |
| approval-gated       | `needsapproval` returns true                       | `calculate`                                              |
| sub-agent delegation | `execute` calls `this.subagent(codeagent, 'main')` | `generatecode`, `debugcode`, `reviewcode`, `explaincode` |

### codeagent (`src/agents/code-agent.ts`)

extends `agent<env>` (not `aichatagent` — no chat history needed). exposes four `@callable` methods invoked by `chatagent` via `this.subagent()`. uses `generatetext` (not `streamtext`) since it returns complete strings to the orchestrator. implements `onrequest` returning 404 to suppress partyserver's "not implemented" log.

### frontend (`src/app.tsx`)

react 19 spa using cloudflare's kumo design system. connects to `chatagent` via `useagent` + `useagentchat` (websocket). handles: image attachments (drag-drop/paste/click), mcp server management panel, reasoning display, tool approval ui, and dark/light theme (stored in `localstorage`).

### adding a new specialist agent

1. create `src/agents/your-agent.ts` extending `agent<env>` with `@callable` methods and `onrequest` returning 404.
2. re-export from `src/server.ts`: `export { youragent } from './agents/your-agent';`
3. add binding + migration to `wrangler.jsonc`.
4. run `bun run types`.
5. add tools in `chatagent.onchatmessage` that call `this.subagent(youragent, 'main')`.

## cloudflare workers notes

**always retrieve current cloudflare docs before working on workers, kv, r2, d1, durable objects, queues, vectorize, ai, or agents sdk** — your knowledge may be outdated.

- docs: https://developers.cloudflare.com/workers/
- agents sdk: https://developers.cloudflare.com/agents/
- workers ai models: https://developers.cloudflare.com/workers-ai/models/
- limits: each product's `/platform/limits/` page

## key customization points

- **system prompt / orchestration rules**: `system` string in `chatagent.onchatmessage` (`src/server.ts`)
- **model**: `workersai('@cf/moonshotai/kimi-k2.5', ...)` in both `server.ts` and `code-agent.ts`
- **worker name / deploy url**: `name` field in `wrangler.jsonc`
