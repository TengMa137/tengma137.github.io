---
title: Local research agent
description: A paper question-answering agent with shared sources and an evaluation of retrieval quality and cost.
date: 2026-04-26
notebook: agents-rag
---

I built this agent to answer questions over papers, webpages, and books. Workers could search a shared document store and leave source IDs for review.

## How it works

The runner turns a research question into objectives, starts workers, and sends their summaries and a document catalog to a final synthesis call. The [architecture note](../posts/2026-3-15-AgentSystem2.md) shows where a supporting passage can be lost between the worker and the final answer.

## What I measured

On the reranked paper question set, Zoom put relevant evidence first on 88% of questions. Flat lexical search was close at 86%. In the recorded timing comparison, the full Zoom pipeline averaged 16.0 seconds, and lexical search averaged 4.7 seconds. The [evaluation note](../posts/2026-4-26-AgentSystem3.md#The%20recorded%20comparisons) has the full results and the limits of the comparison.

[Read the implementation](https://github.com/TengMa137/localAgent)
