---
title: "LLM Evolution, Part 4 · What happens between model calls"
date: 2026-10-24
publishDate: 2026-12-01
description: "Trace a research agent from a tool request to evidence, and test which parts of the harness improve the outcome."
---

[Series in the AI archive](/archive/ai_post/#llm-evolution) · [Part 3 · Inference](/posts/llm-evolution-inference/)

In the [April RAG evaluation](/posts/2026-4-26-agentsystem3/), Zoom could ask for more evidence when its first pass left the answer under-supported. That decision is a small example of agency. The model proposes what to do next, the surrounding program decides whether and how to do it, and the result can change the next model call. The design question is where to put the judgment calls and where to keep the steps predictable.

## From retrieved context to an action–observation loop

The original retrieval-augmented generation paper combines a learned model with an external document index. Toolformer studies how a language model can learn to insert useful API calls. ReAct interleaves reasoning, actions, and observations, giving the model opportunities to change course. Those papers address different pieces of a system. One supplies information, one studies how to learn when to use a tool, and one makes feedback part of the execution loop. [RAG](https://papers.nips.cc/paper/2020/hash/6b493230205f780e1bc26945df7481e5-Abstract.html) · [Toolformer](https://proceedings.neurips.cc/paper/2023/hash/d842425e4bf79ba039352da0f658a906-Abstract-Conference.html) · [ReAct](https://arxiv.org/abs/2210.03629)

A harness is the code that runs the loop. It decides which context and tools the model receives. It validates a proposed call, executes it under the available identity, records the outcome, and prepares the next input. A protocol such as MCP gives hosts and servers a common interface. The application's permissions and stopping rules still need an owner. In a research agent, reading a source and ingesting it into a shared store can have different permissions. [MCP architecture](https://modelcontextprotocol.io/specification/2025-11-25/architecture) · [Authentication and workload identity](/posts/2026-5-18-auth/)

## A worked trace from a research question to a citation

This example draws on the March and April designs. It illustrates how a final synthesis step could use exact evidence spans. [March case study](/posts/2026-3-15-agentsystem2/) · [April evaluation](/posts/2026-4-26-agentsystem3/)

| Step | What the model contributes | What the harness can record |
|---|---|---|
| Find candidates | It reads a question about an experimental method and sees a small map of likely paper sections. | Deterministic retrieval produces candidate section IDs and scores. |
| Ask for evidence | The visible snippet gives the result but omits the evaluation conditions. The model requests the methods section. | The harness validates the section ID, fetches the permitted text, and records the source span. |
| Check sufficiency | The model gets the new observation and can answer, request another passage within the budget, or report a gap. | The harness records the evidence returned and enforces the call limit. |
| Cite | The harness could supply the synthesis call with the relevant text and source ID. | The source ID can be resolved to the passage. A reviewer can check whether it supports the claim. |

A tool schema can constrain the shape of the request. That helps the harness parse it. A valid section ID still leaves a question about whether the section answers the research question. Both checks matter, and each requires different evidence.

## Keep the state that another call can use

The KV cache speeds up reuse of a token prefix. The model's current context contains the selected tokens for one call. The shared store holds source IDs and passages that survive individual calls or worker sessions. In the March implementation, workers logged source IDs. The synthesis call received worker summaries and a document catalog. In a design that supplies original spans at synthesis, the source IDs could help recover a qualifier that compaction removes. [Synthesis inputs](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/run_agents.py#L302-L313) [KV cache](/posts/2024-5-30-kvcache/) · [March case study](/posts/2026-3-15-agentsystem2/) · [Lost in the Middle](https://aclanthology.org/2024.tacl-1.9/)

Anthropic's 2026 case study describes a planner, generator, and evaluator with structured handoffs. That gives a concrete architecture to examine when work outlives one session. A September 2026 preprint varies planning, action space, and context management in a shared coding harness. Its results support measuring these components separately, including whether context management prevents overflows under a tighter budget. Adding workers also creates another handoff to evaluate. In the research agent, I would check whether workers find independent supporting passages and whether the synthesizer can still resolve each source. [Anthropic harness case study](https://www.anthropic.com/research/harness-design-long-running-apps) · [Harness ablation preprint](https://arxiv.org/abs/2609.20804)

## Test whether more evidence helps

The April tables compare full pipelines. To test whether the trigger helps, give each question the same starting passages. Compare stopping there, always adding the next five passages, and adding them only when requested. Count supported answers and extra calls in each case. The [paired evaluation plan](/posts/agent-systems-rag-evaluation/) explains what to hold fixed and how to interpret the outcomes.

This is the same question that runs through the series. Architecture determines what the model can carry forward, training shapes what it tends to do, and serving sets the cost of asking again. The harness determines what the model can observe and act on. A useful evaluation shows which of those changes made the outcome better and how much it cost.
