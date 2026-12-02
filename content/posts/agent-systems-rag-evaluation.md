---
title: "Agent Systems, Part 3 · When does showing more evidence help?"
date: 2026-11-26
publishDate: 2026-12-01
math: true
description: "Read a RAG benchmark by separating evidence retrieval, answer support, and the cost of expanding a search."
---

[Series archive](/archive/agent_systems/) · [Part 2](/posts/agent-systems-delegation/)

An added passage points to the right paper. The final answer still cites the wrong paragraph. The retriever improved, the answer did not, and a single end-to-end score leaves those events tangled. In the [April evaluation](/posts/2026-4-26-agentsystem3/), Zoom has a second decision that the flat pipelines lack. It can ask for more evidence. Testing that decision takes a different experiment from ranking the complete pipelines.

## Three places where evidence can disappear

```mermaid
flowchart TD
    A["Corpus and gold evidence"] --> B["Candidates from retrieval"]
    B --> C["Passages after ranking and clipping"]
    C --> D["Claims and citations"]
    B --> E["Did any candidate contain the evidence?"]
    C --> F["Did the model receive the supporting span?"]
    D --> G["Does the cited span support the claim?"]
```

Suppose a methods section is in the top five. A snippet clipped from the start omits the condition that made the result valid. Section recall credits the hit, but the answer model never saw the evidence needed to qualify its claim. Record retrieval success at the candidate stage and again at the actual model input. Then check material claims against the cited passages. That lets you diagnose a candidate recall problem, a clipping problem, and a synthesis problem separately. [April evaluation](/posts/2026-4-26-agentsystem3/) · [RAGChecker, NeurIPS 2024](https://proceedings.neurips.cc/paper_files/paper/2024/hash/27245589131d17368cccdfa990cbf16e-Abstract.html)

## Read the April tables in two directions

The article reports two runs on an Open RAGBench subset over arXiv papers. The first uses no reranker. The second uses a cross-encoder over the top 30 candidates. Within the reranked run, Zoom leads the listed alternatives on Hit@1 (0.88) and judged faithfulness (0.8163). Across Zoom's own two rows, Hit@1 goes from 0.71 to 0.88, while judged faithfulness goes from 0.8283 to 0.8163 and the hallucination score goes from 0.0034 to 0.0170, where lower is better. The article also describes a judge-prompt change. Before attributing differences across runs to reranking, check whether both used the same judge and what else changed. These rows compare configurations. They do not isolate the effect of expansion. [April evaluation](/posts/2026-4-26-agentsystem3/)

## Give the extra passages a fair test

In the April implementation, a model can request expansion, and the harness then appends the next five passages from the already ranked list. Start by testing that trigger. Freeze the question set, corpus snapshot, initial candidates and reserve, reranker, answer model, snippet clipping and packing rules, final evidence-token cap, and grading rubric. Run each question through all three conditions. [April evaluation](/posts/2026-4-26-agentsystem3/)

| Condition | Allowed search | What a comparison can tell us |
|---|---|---|
| One pass | Initial candidates only | Baseline for cost and supported answers |
| Always expand | Append the same next five reserve passages for every question | Value of expansion without a trigger |
| Model-triggered expansion | Append those same passages only when requested | Whether the model allocates expansions to useful questions |

The always-expand and triggered arms share the same expansion rule and ceiling. Report the realized calls, tokens, and latency as well, since the triggered policy can stop early. Treat free-form follow-up search as a separate experiment. Force a second pass in both arms and compare a fixed query rule against a model-generated query to isolate that choice.

For each answerable question $i$, let $s_{i,a}$ be 1 if arm $a$ addresses the question, includes the essential conditions listed in a rubric defined before the run, and supports its material claims with the cited passages. Set it to 0 otherwise. Record abstentions separately. On a distinct unanswerable subset, record correct abstention and unsupported answers separately. The paired change in supported-answer rate against the one-pass arm is:

{{< math >}}
$$
\widehat\Delta
  = \frac{1}{n}\sum_{i=1}^{n}(s_{i,\mathrm{adaptive}}-s_{i,\mathrm{one}}).
$$
{{< /math >}}

Here is a hypothetical result for 100 answerable questions. These are sample numbers to show how the decision would work.

| Condition | Supported answers | Extra expansions issued |
|---|---:|---:|
| One pass | 70 | 0 |
| Always expand | 76 | 100 |
| Model-triggered expansion | 75 | 28 |

The triggered policy would deliver five more supported answers than one pass while issuing 72 fewer expansions than always expanding. These totals cannot tell you whether it reliably helps the same questions. If nine questions improve and four worsen relative to one pass, the net gain is five, and the 13 reversals show which cases to inspect. Report paired uncertainty, using paper-level resampling when questions from the same paper share evidence. Also report total tokens and median and tail latency. A manual audit can check whether disagreements come from the system or the judge. [Anthropic, Demystifying evals](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) · [RAGChecker](https://proceedings.neurips.cc/paper_files/paper/2024/hash/27245589131d17368cccdfa990cbf16e-Abstract.html)

## What would change the design?

If always expanding and triggering recover the same missing spans at similar cost, the fixed rule is easier to reproduce. If the trigger maintains support while skipping most expansions, it earns its place through cost and latency. If it improves the supported-answer rate, inspect the recovered spans before adding more tools or workers. The goal is to spend another action where it changes the evidence available to the answer.
