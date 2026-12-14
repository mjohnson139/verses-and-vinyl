---
title: OpenRouter tool calls and streaming from the app (spike #163)
module: app
date: 2026-12-14
problem_type: spike
component: helper
severity: medium
tags: [openrouter, ai, helper, tools, streaming, sse, provider-seam, cors]
---

## Question

Can the app use OpenRouter for the song chat and the app-wide Ask, with tool calls and streamed replies, through the provider seam in `app/src/helper/chatProvider.ts`? What does the seam need, and how do we filter the model list?

**Answer, pending a live run with a key:** yes. Use OpenRouter's OpenAI-style Chat Completions API (`POST https://openrouter.ai/api/v1/chat/completions`) with plain `fetch` and a small SSE parser of our own. Add no package. Map its replies into the same `ToolProvider` results and error codes that the Anthropic provider gives. List models from `GET /api/v1/models?supported_parameters=tools`.

## What was checked (2026-12-14)

The cloud session had no OpenRouter key, so this spike used the public docs and the endpoints that need no key. The live checks that need a key are listed under "Still to check" and move to #164.

| Check | Result |
|---|---|
| Model list, no key | `GET /api/v1/models` gives 466 models. With `?supported_parameters=tools`, 379. The biggest families with tools: openai 91, qwen 45, google 40, anthropic 34, z-ai 22, deepseek 18, mistralai 17. 106 ids have a `:` suffix (for example `:batch`, `:free`, `:tee`). 10 are free. |
| Model fields | Each model has `id`, `name`, `context_length`, `pricing.prompt` and `pricing.completion` (dollars per token, as strings), `supported_parameters` (for example `tools`, `tool_choice`, `reasoning`, `structured_outputs`), `architecture` and `expiration_date`. |
| CORS | The preflight for `POST /api/v1/chat/completions` returns 204 with `access-control-allow-origin: *` and allows `Authorization`, `Content-Type`, `HTTP-Referer` and `X-Title`. So the web export can call it in tests. Native builds do not use CORS. |
| No key | `{"error":{"message":"No cookie auth credentials found","code":401}}` with status 401. |

## What the docs say

Sources: [API overview](https://openrouter.ai/docs/api/reference/overview), [streaming](https://openrouter.ai/docs/api/reference/streaming), [tool calling](https://openrouter.ai/docs/guides/features/tool-calling), [errors](https://openrouter.ai/docs/api/reference/errors-and-debugging).

- **Request.** `Authorization: Bearer <key>`. Body: `model`, `messages`, `tools`, `tool_choice`, `stream`, `max_tokens`. Optional `HTTP-Referer` and `X-Title` (or `X-OpenRouter-Title`) name the app on OpenRouter. Do not send them: they tell a third party which app sent the request, and the app has no site.
- **Tools.** Chat Completions tools are `{ type: "function", function: { name, description, parameters } }`. Send `tools` on every request of the loop. The reply has `message.tool_calls[]`, each with `id`, `type` and `function.name`, and `function.arguments` as a JSON **string**. Tool results go back as `{ role: "tool", tool_call_id, content }`, after the assistant message that asked for them.
- **Streaming.** `stream: true` gives SSE `data:` lines and ends with `data: [DONE]`. Lines that start with `:` (for example `: OPENROUTER PROCESSING`) are keep-alive comments: skip them before `JSON.parse`. Usage comes in a last chunk before `[DONE]`. The final `finish_reason` shows twice (on the last content chunk and on the usage chunk): take the first.
- **Errors before the reply starts:** a normal status and `{ error: { code, message, metadata? } }`. 401 key, 402 no credits, 403 moderation or guardrail (`metadata.reasons`, `flagged_input`), 408 timeout, 429 rate limit, 502 model down, 503 no provider.
- **Errors after the reply starts:** status stays 200. The last chunk has a top-level `error` and `finish_reason: "error"`. A 200 reply that is not streamed can also hold only `error`. Check for `error` in every chunk.
- **`finish_reason`** is normalized to `tool_calls`, `stop`, `length`, `content_filter`, `error`. `native_finish_reason` keeps the provider's own value. A refusal can come as `finish_reason: "content_filter"` with `message.refusal`.
- **Stop.** Aborting the request stops it, but only some providers stop billing (the docs list Groq, Google, Mistral and Perplexity as providers that keep running). The Stop button still works for the songwriter; the note in Settings should say that some models charge for the full reply.

## Recommendation for #164

1. **One new provider, no new package.** `openRouterProvider.ts` implements `ChatProvider` and `ToolProvider` with `fetch` (`expo/fetch` on native, as #158 does for Anthropic) and an SSE line parser (`sse.ts`, pure and unit tested). The OpenAI SDK would add a package for one endpoint; plain `fetch` is enough.
2. **Map at the seam, not in the callers.** Turn our catalog tools (`catalogTools()`) into the function-tool shape. Turn `tool_calls` into the same tool-use list that `askHelper` reads, and tool results into `role: "tool"` messages. Parse `function.arguments` with `JSON.parse` in a `try`: a bad string becomes a rejected call that the catalog check already handles (#137 R3), never a crash.
3. **Streamed tool calls.** Collect `delta.tool_calls[i]` by `index`: the first piece has `id` and `function.name`, later pieces add to `function.arguments`. Run nothing until `finish_reason` arrives. This is the OpenAI stream shape; the live run must confirm it for each test model.
4. **Same error codes** (`ProviderErrorCode` in `chatProvider.ts`). 401 → `bad_key`; 402 → a new `no_credits` ("Your OpenRouter account has no credits."); 403 and `content_filter` → `refused`; 408 → `timeout`; 429 → `rate_limited`; 502 and 503 → `overloaded`; a cut stream → `offline`; `finish_reason: "error"` → `failed`; `length` with no text → `too_long`.
5. **Model picker.** Fetch the tools list once when the picker opens (on a tap, with the helper on and OpenRouter selected, so the host rule holds). Hide ids with a `:` suffix, models with an `expiration_date` in the past, and models without `tool_choice`. Sort by company, then name. Show the price per million tokens. Remember the last pick. Suggested defaults, for a first look only: one Anthropic, one OpenAI and one open model (the live run picks them).
6. **Anthropic's own API stays the default.** OpenRouter's Anthropic-style `/api/v1/messages` endpoint was found only in third-party pages, and they say it serves Claude models only. Do not build on it.

## Still to check (needs a key, moves to #164)

- [ ] Send the same tool-use ask to three models (one Anthropic, one OpenAI, one open model). Record the streamed `tool_calls` pieces and the time to the first words.
- [ ] Force a mid-stream error (a very small `max_tokens`, or abort) and record the last chunk.
- [ ] Run one ask from an iPhone build with `expo/fetch` and confirm that text streams in.

The key must not go into this repo, a workflow or the cloud environment. Either the owner runs the checks on V&V Preview with his own key once #164 is on preview (the #165 gate), or the owner adds a key as an environment secret for one session. That choice is the owner's.
