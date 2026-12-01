---
title: 'Designing AI Agent Systems Under Real-World Constraints'
date: 2025-12-30
tags:
  - Agent systems
  - AI systems
linkTitle: Design constraints
notebook: agents-rag
---

<span id="the-gap-between-working-and-holding-up"></span>

A small schema change triggered a full index rebuild in one of my agent projects. Embeddings were regenerated more often than I expected, cold starts became common, and requests slowed down. The agent looked ready in a demo. Operating it taught me to ask what a change will invalidate and how much work the system will have to repeat.

### System Design Matters More Than Agent Intelligence

One shift that changed how I approach agents was moving from asking *how smart the agent is* to asking *how the whole system behaves*.

An agent system is rarely just an LLM call. It’s a pipeline that starts long before inference and continues after a response is generated. Data needs to be ingested, transformed, stored, retrieved, and served reliably. Each stage introduces its own constraints.

I now check what invalidates an index and how much a rebuild repeats before tuning the agent loop.

### Cost and Latency Are Design Inputs

In demos, cost is invisible. In real systems, it quickly becomes impossible to ignore.

Token usage accumulates faster than intuition suggests. A longer prompt adds input tokens. A tool call can add a network round trip, more tokens, and another model invocation. I care about how often that extra work changes the answer and how often the request exceeds its latency budget.

There isn’t a single correct tradeoff, but ignoring the tradeoff entirely is usually the mistake.

Estimating cost early, separating latency-sensitive paths from offline work, and being intentional about caching often mattered more than prompt tweaks.


### Sometimes the Best Agent Uses Fewer Models

One uncomfortable realization I’ve had more than once is that some problems don’t need an agent at all.

In one system, I replaced a multi-step loop with structured retrieval and a constrained generation step. That reduced cost and latency in that workflow and made the retrieval path easier to inspect. The question I now ask before adding another model call is what evidence that call can obtain or what decision it can improve.


### Data Work Dominates Everything Else

Fine-tuning sounds exciting. Dataset construction rarely does.

User behavior is noisy, feedback is biased, and logs are incomplete. Before any training begins, there is usually a long phase of defining what “good” even means and deciding which failures matter.

When fine-tuning is introduced, it also adds operational complexity: models must be served reliably, compared against previous versions, and rolled back when necessary.

In practice, I spend the early work deciding which evidence is good enough to train on and which examples should stay available for evaluating the next version.


### Observability Turns Guessing Into Learning

Without observability, teams end up guessing.

Was a failure caused by retrieval? By prompting? By the model? Or by the underlying data changing?

In my local agent project, a prompt change increased fallback behavior on some inputs while latency and costs stayed stable. It took time to understand because those aggregate measures could not distinguish a normal completion from a fallback. I would now record the prompt version, the route taken, and the terminal outcome at the request level, then replay affected inputs before attributing the difference to the model. The [research-agent case study](/posts/2026-3-15-agentsystem2/) follows a tool result through continuation and synthesis.


<span id="building-ai-systems-is-a-long-game"></span>

### Change Is Inevitable — Make It Safe

AI systems evolve constantly. Prompts change, models are replaced, embeddings are regenerated, and retrieval logic improves. Each of these changes can silently degrade user experience if rolled out carelessly. The ability to deploy gradually, compare versions, and roll back quickly often matters more than the improvement itself.


### Determinism Is Underrated

Early on, I accepted non-determinism in LLM systems as unavoidable. Over time, I started treating determinism as a design goal. That doesn’t mean removing creativity. It means deciding carefully where variability belongs.

Core system paths benefit from constrained outputs, versioned prompts, and predictable behavior. Creative generation can live at the edges. The closer a component is to core functionality, the less freedom it should have.


### Users Will Surprise You

Once a system is live, people will use it in ways you didn’t expect. I treat malformed inputs and unexpected tool requests as paths worth testing. Scope checks on actions and validation of tool arguments give me a place to handle those cases predictably.


### Humans Never Fully Disappear

Even highly automated systems involve people somewhere in the loop. Someone reviews failures, handles escalations, or corrects outputs.

Designing those human touchpoints intentionally is far better than discovering them during an incident.
