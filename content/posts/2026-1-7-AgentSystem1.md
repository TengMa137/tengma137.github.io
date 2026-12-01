---
title: 'Choosing the right Frameworks and tools for Agents'
date: 2026-01-07
tags:
  - Agent system
  - AI in production
  - Framework and toolchain selection
linkTitle: Choosing an agent framework
notebook: agents-rag
---

In the [previous post](/posts/2025-12-30-agentsystem/), I described how a working agent can run into problems with ingestion, latency, or fallback behavior. The next question is which parts of the system a framework should own.

When I was choosing a framework for my first agent, I wanted to see which code became simpler and where it became harder to trace a decision. A small task that can run with either design gives me a way to make that comparison.

## Agents Are Just Systems of LLM Calls

The first useful reframing is to stop treating “agents” as a special category.

Mechanically, an agent system is just coordinated LLM calls with shared context, routing logic, tool invocation, retries, and termination conditions. Once you see that, frameworks stop feeling magical and start feeling like what they are: **opinions about control flow, state, and observability**.


## Writing Your Own Agent Loop vs Using a Framework

A small loop can teach the mechanics: call the model, validate a proposed tool request, execute an allowed call, return the observation, and stop at an answer or a budget limit. Shipping that loop also means owning retries, cancellation, continuing interrupted work, and traces.

Test the same task in both designs. Give the agent a read-only lookup tool and return a timeout on its first call. Check whether you can tell which request failed, how many retries occurred, and why the run stopped. Then interrupt the run after a recorded result and test how it resumes. A framework earns its place when it handles such paths in a way you can inspect and maintain.

## Comparing Popular Agent Framework Styles

Packages differ in which parts of that loop they expose as first-class abstractions. A graph can make possible transitions explicit. If a node asks the model to choose an edge, repeated runs can still take different paths. Inspect the trace and the stored state to see what the framework can replay.

<span id="agent-framework-comparison-real-world-by-2025"></span>

### Agent Framework Comparison

The table is a guide to what to try. The linked documentation was checked in December 2026. Record the package release and model provider when repeating the checks.

| Framework | Documented abstraction | What I would test |
|---|---|---|
| [LangChain](https://docs.langchain.com/oss/python/langchain/agents) | Tool-using agents and middleware | Can I trace the selected tool and intercept failures at the boundary I need? |
| [LangGraph](https://docs.langchain.com/oss/python/langgraph/persistence) | Graph state and checkpointing | What does a resumed run replay, and which actions need deduplication? |
| [LlamaIndex Workflows](https://developers.llamaindex.ai/python/llamaagents/workflows/) | Event-driven steps | Can I carry source IDs through retrieval and synthesis? |
| [Pydantic AI](https://pydantic.dev/docs/ai/core-concepts/output/) | Typed outputs and validation | What happens when the returned object fails validation, and how is the retry bounded? |
| [CrewAI](https://docs.crewai.com/en/concepts/crews) | Roles, tasks, and process choices | Can I trace which agent owned an incomplete handoff? |
| [AutoGen AgentChat](https://microsoft.github.io/autogen/stable/user-guide/agentchat-user-guide/tutorial/teams.html) | Team patterns and termination | Can I reproduce the stop reason when participants disagree or repeat themselves? |

## Retrieval Is Task-Specific, Not Vector-by-Default

I pick a retrieval baseline from the kind of input and evidence a task needs. An exact record lookup and a question that paraphrases a paper are different search problems.

| Search Target / Task Type                    | Baseline to test         | Why                                              |
| -------------------------------------------- | ----------------------------- | ------------------------------------------------ |
| Code search                                  | Lexical (BM25, trigrams)      | Token-level precision and symbol matching matter |
| Exact record lookup                          | SQL / key-value               | Deterministic, cheap, predictable                |
| Structured entities (users, orders, configs) | SQL + indexes                 | Clear schema, no semantic ambiguity              |
| Metadata filtering                           | SQL / column filters          | Applies a declared predicate         |
| Log / trace search                           | Lexical + time filters        | Ordering and exact matches dominate              |
| FAQ / doc QA                                 | Embeddings                    | Semantic similarity helps recall                 |
| Natural-language to data                     | Hybrid (filters + embeddings) | Structure first, semantics second                |
| Long-form research                           | Hybrid + reranking            | Balance recall and precision                     |
| Mixed or unknown queries                     | Hybrid                        | Compare recall and added latency with simpler baselines                     |

My starting point is the cheapest baseline that can recover the evidence, then a comparison on representative queries. The [paper QA evaluation](/posts/2026-4-26-agentsystem3/) reports how lexical, vector, hybrid, and hierarchical variants performed on one corpus.


### RAG Pipelines Are a Spectrum, Not a Pattern

Add each stage for a reason you can measure. Metadata filters help scope a search. Hybrid retrieval can recover different candidates from lexical and vector paths. Reranking can improve where a useful candidate appears. A second retrieval pass can recover missing evidence at an additional latency and token cost. For each change, keep a record of what entered the candidate set and which spans reached the model.

### Databases Are Part of the Retrieval Design

These are starting points for evaluating a storage choice:

| Context                           | Reasonable Choice   |
| --------------------------------- | ------------------- |
| Local / small datasets            | SQLite + FTS5       |
| Local vector search               | SQLite + sqlite-vec |
| Existing Postgres stack           | Postgres + pgvector |
---

There are many great opensource project optimized for search, such as **LanceDB**, a strong choice when you want fast local or cloud vector search with good developer ergonomics. Useful once vector workloads become central - not required on day one.
**Meilisearch** is excellent for search-first applications (docs, catalogs, dashboards). If search is a core product feature rather than a supporting capability, it can replace large parts of a custom retrieval stack.

The goal isn’t picking the “best” database up front. It’s choosing something that lets the retrieval system evolve as usage becomes real, instead of starting at maximum complexity and discovering later that most queries never needed embeddings in the first place.


## Monitoring and Evaluation Are Not Optional

Once agents and RAG systems leave notebooks, **observability becomes part of the architecture**, not an afterthought.

Check the installed framework and provider for trace coverage. OpenTelemetry defines [GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/), and exporters and integrations still differ in what they emit. I would run one successful call and one failing tool call, then inspect the emitted spans and whether sensitive prompt or tool data can be omitted.

### Monitoring & Evaluation Approaches

| Observation Backend         | Examples                            | Strengths                      | Tradeoffs                | When It Makes Sense     |
| --------------------------- | ----------------------------------- | ------------------------------ | ------------------------ | ----------------------- |
| **Framework-native**        | LangSmith, LlamaIndex Observability | Framework-specific views | Framework lock-in        | Single-framework stacks |
| **Framework-agnostic**      | Langfuse, Helicone, W&B             | Cross-framework visibility     | Integration effort       | Mixed agent stacks      |
| **OTel-compatible backend** | Jaeger, Grafana Tempo, Honeycomb    | Vendor-neutral, infra-native   | Lowest-level abstraction | Mature platforms        |
---

Orthogonally, you can add custom evaluation metric as needed. At minimum, you want visibility into:

* prompt versions
* retrieved documents
* tool calls
* latency and token usage
* failure and retry paths

Those records let me inspect whether a search failed, a timeout triggered a retry, or the model received evidence and left it unused.


## MCP Is a Coordination Tool, Not an Intelligence Upgrade

The [Model Context Protocol](https://modelcontextprotocol.io/specification/2025-11-25/architecture) defines how hosts connect to servers that expose tools and other capabilities. That can help when applications reuse the same interfaces. The host still needs to decide which identity can perform an action, whether to retry it, and how to represent failures to the model. For a tool used by one small application, I would compare a direct function call with the additional integration boundary.

<span id="tool-choice-is-about-constraints-not-fashion"></span>

## What I check before choosing a framework

Across production systems, tools change constantly. Constraints don’t.

* Latency budgets.
* Cost ceilings.
* Data freshness.
* Observability.
* Failure tolerance.

Good tools make these constraints explicit and manageable. Bad ones hide them until the system becomes fragile.

The goal isn’t to pick the “best” framework or RAG pipeline. It’s to pick ones that fail in ways you can understand, debug, and recover from.



The [local research-agent case study](/posts/2026-3-15-agentsystem2/) shows what I chose for one system and where the framework sat in the loop.
