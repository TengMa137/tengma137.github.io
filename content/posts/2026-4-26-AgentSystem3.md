---
title: 'Evaluating RAG Pipelines: What Actually Helped'
date: 2026-04-26
tags:
  - AI Agent system
  - Retrieval Augmented Generation
  - RAG Evaluation
  - Context Engineering
linkTitle: Evaluating RAG pipelines
notebook: agents-rag
translationKey: rag-evaluation
---

A retriever can find the right section and still send the answer model a snippet that omits the result. That distinction became important when I evaluated the [research agent](/posts/2026-3-15-agentsystem2/) on questions about papers. I wanted to know which pipeline found the right evidence, which produced a supported answer, and what the extra work cost.

## The setup

I used an arXiv subset of [Open RAG Benchmark](https://huggingface.co/datasets/ABGenAI/open_ragbench) with section-level evidence labels and reference answers for this evaluation. I compared four pipelines:

- **Lexical** retrieves section chunks by text match.
- **Vector** retrieves from the same section chunks using embeddings.
- **Hybrid** combines candidates from the lexical and vector retrievers.
- **Zoom** starts with a hierarchy of paper, section, and subsection nodes, then selects spans from that structure.

Exact terms such as a method name or a mathematical symbol can make lexical search effective on these papers. A paraphrased question can favor a different retriever. The first three configurations use flat section chunks, and Zoom uses a document hierarchy and its own evidence selection. The results compare pipelines with those design choices bundled together.

<span id="the-latest-result"></span>

## The recorded comparisons

In the run with a reranker, Zoom put a labeled result first on 88% of queries, compared with 86% for flat lexical search. In the recorded timing comparison, Zoom averaged 16.0 seconds end to end and lexical search averaged 4.7 seconds. The runs compare complete pipelines.

**Hit@1** is how often the first result is labeled relevant. **Recall@5** is the share of labeled evidence recovered in the first five results.

The first evaluation used 100 queries, `k=5`, an LLM judge, and no reranker. The tables reproduce the recorded scores. The article does not record enough configuration to reproduce these runs exactly. In particular, keep the dataset revision and question IDs, candidate-list IDs, answer and judge model versions, judge prompt, judge normalization, and evidence-token cap with a rerun.

| Pipeline | Hit@1 | Recall@5 | MRR | NDCG@5 | Correctness | Faithfulness | Hallucination |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Lexical | 0.69 | 0.96 | 0.8012 | 0.8415 | 0.9300 | 0.7823 | 0.0278 |
| Vector | 0.60 | 0.89 | 0.7265 | 0.7682 | 0.9381 | 0.7862 | 0.0403 |
| Hybrid | 0.70 | 0.95 | 0.8078 | 0.8441 | 0.9428 | 0.7904 | 0.0426 |
| Zoom | 0.71 | 0.95 | 0.7944 | 0.8289 | 0.9495 | 0.8283 | 0.0034 |

The second run used [gte-reranker-modernbert-base](https://huggingface.co/Alibaba-NLP/gte-reranker-modernbert-base) as a cross-encoder over the top 30 candidates.

| Pipeline | Hit@1 | Recall@5 | MRR | NDCG@5 | Correctness | Faithfulness | Hallucination |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Lexical | 0.86 | 0.97 | 0.9017 | 0.9189 | 0.9360 | 0.7857 | 0.0456 |
| Vector | 0.85 | 0.96 | 0.8898 | 0.9073 | 0.9320 | 0.8007 | 0.0513 |
| Hybrid | 0.86 | 0.97 | 0.9003 | 0.9177 | 0.9433 | 0.7904 | 0.0386 |
| Zoom | 0.88 | 0.99 | 0.9253 | 0.9403 | 0.9600 | 0.8163 | 0.0170 |

Within the reranked run, Zoom led the four configurations on Hit@1 (0.88), Recall@5 (0.99), judged correctness (0.9600), and judged faithfulness (0.8163). Its hallucination score was the lowest in that table. Those are rankings on this question set and under the run's evaluation. The judge assigned a severity score. The table reports normalized severity rather than the fraction of answers with hallucinations. The judge guidance was updated to describe 0 as no hallucination and 3 as severe hallucination before normalization.

Across the two Zoom rows, Hit@1 rose from 0.71 to 0.88. Judged faithfulness fell from 0.8283 to 0.8163, and the reported hallucination score rose from 0.0034 to 0.0170. Verify that both rows used the same judge and normalization before interpreting changes in judged scores. Even with a matched rubric, the table comparison does not isolate the effect of reranking, evidence expansion, or clipping.

<span id="why-zoom-improved"></span>

## Why Zoom keeps the initial evidence

The first retry behavior replaced the initial evidence when the model judged it insufficient. I saw cases where the right paper was already present, but its visible excerpt omitted a detail. Replacing those nodes sent the search away from an otherwise useful lead.

The revised pipeline keeps the first five ranked nodes. If the model requests more evidence, the harness appends up to five more nodes from the already ranked list. It then prepares the combined evidence within the configured context window. The design preserves a good lead when a first excerpt is incomplete. An added passage can also introduce noise, or compete for space when the context is packed. The tables above leave both consequences open.

```mermaid
flowchart TD
    A["First five ranked evidence nodes"] --> B{"Model requests more?"}
    B -->|Yes| C["Keep initial set and append up to five reserve nodes"]
    B -->|No| D["Pack evidence within context budget"]
    C --> D
    D --> E["Answer with the evidence received"]
```

## Query-aware snippets matter

A gold section may appear in the top five while the snippet excludes the sentence needed to answer the question. I changed clipping to center long excerpts around a lexical match and split overlong sections into smaller child leaves while retaining their section mapping. These changes aim to surface the passage rather than only the section title. To separate retrieval from clipping, record whether the gold section appeared in the candidate set and whether the supporting span reached the answer model.

## The reranker lesson

Candidate retrieval and reranking have different jobs. A cross-encoder can move a relevant candidate higher in the list it receives. The candidate generator controls which passages are available to promote. Hit@1 measures whether the top result is relevant. Recall@5 measures how much of the labeled evidence appears in the first five. Use both because either stage can fail while the other works.

The reranked configurations all report higher Hit@1 than their earlier counterparts. To estimate the effect of the reranker itself, score the same saved candidate lists with and without it and hold clipping, answer generation, and grading fixed.

## What the metrics say

Lexical retrieval remains a competitive baseline on these papers. In the reranked table it reaches 0.86 Hit@1 and 0.97 Recall@5, ahead of the vector configuration on both measures. Hybrid matches lexical on those retrieval measures. The strength of lexical retrieval here gives me a reason to compare simpler systems first on similarly structured paper collections.

The reported timing comparison also matters. Zoom averaged about 11.7 seconds for retrieval and 16.0 seconds end to end. The flat lexical pipeline averaged about 2.2 seconds for retrieval and 4.7 seconds end to end. These are averages for the recorded configurations. They cannot say how much time came from the decision to expand. For a deployment, I would record expansions, model calls, evidence tokens, and median and tail latency per query.

## Flat RAG versus agentic retrieval

The flat pipelines use a fixed retrieval path. Zoom gives a model a bounded decision about whether to append reserve evidence. I would test that decision with three conditions on the same questions and paper snapshot. One uses the initial passages only, one always appends the same reserve passages, and one appends them only when requested. Hold the candidate and reserve lists, reranking, clipping and packing rules, answer model, evidence cap, and judge rubric fixed. Then compare supported answers and extra latency per question.

An answer can cite a true sentence and still miss the requested condition. The judge should check both whether the answer addresses the question and whether the cited passages support the material claims. Review a sample by hand, especially cases that switch from supported to unsupported or in the other direction.

## Takeaway

The recorded runs convinced me to look at the evidence that reaches the answer model, not just at which retriever found a relevant section. Start with a flat baseline, then test the weakest stage of that path. If an extra expansion helps, the traces should show which missing passage it recovered and how much the system spent to get it.
