---
title: 'Building AI Agent Systems - A case study'
date: 2026-03-15
tags:
  - AI Agent system
  - Retrieval Augmented Generation
  - Context Engineering
linkTitle: Research agent case study
notebook: agents-rag
---

I built a local agent to answer questions over papers, webpages, and books. One decision shaped the design: a worker should be able to find a passage and leave a reference that I can inspect after its tool session ends. This post follows that decision through routing, shared retrieval, and the final report. The diagram follows the runner’s explicit objective-list path in the [March 15 implementation](https://github.com/TengMa137/localAgent/tree/7c3e30945c3c460702d24a34622cc40d9dc93064).

## Architecture

A router chooses direct answer, clarification, or research. In research mode, the session's orchestrator can return a typed list of objectives. The runner starts a fresh worker for each objective and collects the results. Workers share a retrieval service and can search the same indexed sources. Once the runner is ready to synthesize, a separate call receives the worker summaries and a catalog of ingested documents. [Router and runner](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/run_agents.py#L226-L313)

```mermaid
flowchart TD
    U["Question"] --> R{"Route"}
    R -->|Direct or clarify| D["Reply"]
    R -->|Research| P["Orchestrator returns objectives"]
    P --> W["Parallel worker runs"]
    W -->|Index eligible content| K["Shared document store"]
    K -->|Evidence spans and IDs| W
    W -->|Summaries| S["Synthesis call"]
    W -->|Trace and source IDs| T["Task log"]
    K -->|Document catalog| S
    S --> F["Report"]
```

I separated planning, worker execution, and synthesis so I could evaluate model choice at each stage. A smaller model is a candidate for bounded searches, while planning and producing a coherent report may benefit from a stronger one. This is a deployment choice to test. The public snapshot uses a shared model configuration in the agent constructors. [Agent construction and outputs](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/agents/research_agent.py#L120-L181) · [Synthesis construction](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/agents/research_agent.py#L323-L350)

## The shared RAG store

The web tools distinguish discovery from ingestion. Search returns candidates. A crawl-and-ingest call processes selected pages and makes successfully indexed content available to the other workers through the shared store. Search results can still miss the right passage, and a crawl can fail or return empty content. The retrieval tool returns fields such as the document ID, node ID, source, and text. A worker can ask to expand a returned node to inspect its full text. [Web tool behavior](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/tools/rag/interceptor.py#L116-L167) · [Search results](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/retrieval/rag.py#L144-L165) · [Node expansion tool](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/tools/rag/toolset.py#L116-L155)

## Context engineering

The orchestrator keeps a session history. Its history processor summarizes older messages once the configured threshold is reached and retains a recent tail. It looks for a boundary that keeps tool calls and their results together. A worker has a different lifetime. A single worker run can execute several tool calls, and its messages can be recorded in the task log. [History processor and worker](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/agents/research_agent.py#L135-L271)

In a continuation experiment, I re-injected a summary of a worker's findings. It repeated evidence the worker could already see in its recent tool results. I removed the duplicate for continuations that kept those results. If a continuation starts with a fresh context or a shorter history, it needs an explicit way to recover the evidence. The following trace is a reconstruction of the handoff, with invented IDs and sample text:

```text
objective    Check which test split Paper A used.
tool result  doc=p17  node=p17-methods  span="Only the in-domain split was evaluated."
worker log   summary="Paper A reports the in-domain split."  cited_node_ids=["p17"]
synthesis    worker summary + document catalog containing p17
```

The example shows the level of detail lost between a tool result and final synthesis. The worker prompt in this snapshot asks for document IDs in the field named `cited_node_ids`. A document ID can get a reviewer back to the paper. A node ID and text span can get them back to the condition that qualifies the claim.

## The synthesis step

I kept synthesis separate so it could focus on turning findings into a report. The March runner sends the original objective, worker summaries, and document metadata into that call. The synthesizer can cite document IDs from those inputs. The March code does not give that call the node expansion tool, so reopening a passage requires a separate step. An improvement I would test is to pass exact source spans alongside each factual finding and evaluate whether the final claims stay supported. [March runner](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/run_agents.py#L302-L313) · [Synthesis prompt](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/agents/research_agent.py#L323-L350)

## What this gets right

The shared store gives workers access to evidence without copying each other's conversational histories. The task log gives me a place to inspect what happened when a search misses or a summary loses a detail. I still need to check which evidence reaches the final report. Keeping an ID somewhere in the system and delivering the supporting passage to the synthesizer are two different checks.

## The retrieval layer

I wanted the agent to read structured papers more like a reader navigating a table of contents. The system indexes a hierarchy of sections and subsections. Nodes carry a title and spans into the source text. Retrieval starts with lexical scores and builds an overview of promising sections. A model can select nodes to expand, and the pipeline retrieves bounded text spans for the answer. The hierarchy helps focus exploration when an answer is likely to live inside a coherent section. It may add little when a flat snippet already contains the evidence or when the source has weak structure. [Retrieval pipeline](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/retrieval/pipeline.py) · [Zoom implementation](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/retrieval/zoom.py)

The [April evaluation](/posts/2026-4-26-agentsystem3/) compares this general retrieval idea with flat lexical, vector, and hybrid pipelines on paper QA. Its results describe those particular configurations and make the next question more precise: does expanding the search improve the support for the answer at a cost worth paying?

<details>
<summary>Why I chose Pydantic AI</summary>

I wanted to validate tool arguments and worker outputs at the interfaces where one component hands work to another. Pydantic AI let me express those contracts as types and run multiple tool calls inside one agent run. A valid output can still contain an unsupported claim, which is why the evidence fields and evaluation matter. [Pydantic AI output documentation](https://pydantic.dev/docs/ai/core-concepts/output/)

</details>
