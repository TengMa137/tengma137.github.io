---
title: "Agent Systems, Part 2 · When should a lead agent delegate?"
date: 2026-11-09
publishDate: 2026-12-01
math: true
description: "Compare a single agent, a fixed workflow, and a lead agent with workers using task structure and measured costs."
---

[Series archive](/archive/agent_systems/) · [Part 1](/posts/agent-systems-loop-engineering/)

Compare how five papers define an out-of-domain benchmark. Each paper can be inspected with a fresh context. Now change the task: determine whether paper B's evaluation depended on an assumption made in paper A. That comparison requires understanding A before deciding which evidence to look for in B. Both sound like “research,” but their dependencies make different agent designs attractive.

## One lead can own the task, with help at the right boundary

I would start with one lead session responsible for the original question, the remaining budget, and the final answer. Give it the ability to delegate when it can write a narrow task whose outcome can be checked independently. The harness should track worker lifetimes, enforce permissions and budgets, and return a clear outcome if a worker fails or times out. The lead can choose what to delegate and what to do with the result.

```mermaid
flowchart TD
    A["Lead holds intent and evidence gaps"] --> B{"Can evidence be collected independently?"}
    B -->|Yes| C["Workers inspect bounded sources"]
    B -->|No| D["Lead takes the next step"]
    C --> E["Return spans and limitations"]
    D --> E
    E --> F["Lead verifies and synthesizes"]
    F -->|Gap remains within budget| A
    F -->|Enough evidence or budget exhausted| G["Answer or report the gap"]
```

For this workload I would stop delegation at one level, with the lead as the only session that can start workers. A worker can report that it needs a different source or a larger budget. The lead makes that decision with the other evidence gaps in view. This keeps the per-task budget visible at the point where it is allocated.

A worker brief should say which question to answer, which corpus it may inspect, the budget, and what evidence counts. Ask for the exact source span, a one-sentence finding, and anything unresolved. The lead can then reopen the span and verify the conclusion. A paragraph of confident prose is cheap to return and expensive to audit when it leaves out the source or evaluation conditions. In the [March case study](/posts/2026-3-15-agentsystem2/), workers logged source IDs while the synthesis call received summaries and a document catalog. Resolving those IDs before synthesis would give the final call access to the evidence it needs to verify the findings. [Worker log](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/agents/research_agent.py#L170-L180) · [Synthesis inputs](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/run_agents.py#L302-L313)

| Shape of the task | Design to compare first | Main cost to watch |
|---|---|---|
| Tight sequence where each result changes the next question | One agent loop | Context growth, repeated attempts |
| Stable, known subtasks such as inspecting one section per supplied paper | Fixed fan-out with a merge step | Redundant retrieval and merge errors |
| Open-ended search with separable evidence gaps | Lead that delegates selectively | Briefs, duplicated work, verification, and stragglers |

## Put a number on the coordination cost

For illustration, suppose a lead spends $d$ seconds defining independent tasks, workers take $t_i$ seconds each, and checking and merging takes $m$ seconds. If the workers can actually run at the same time and the lead waits for all of them, a simple latency estimate is:

{{< math >}}
$$
T_{\mathrm{parallel}} = d + \max_i t_i + m.
$$
{{< /math >}}

With three branches taking 9, 8, and 5 seconds and 6 seconds of total coordination, wall time is 15 seconds. Doing the three searches in series at those same durations takes 22 seconds before any merge. If both designs need the same 6 seconds of planning and verification, the comparison is 15 versus 28 seconds. The workers still consume 22 seconds of combined worker time, plus whatever the lead consumes. A rate limit, a dependency between tasks, or a costly verification step can erase the wall-time saving. Measure elapsed time and total model or tool work separately.

![Timing diagram. Three parallel searches and lead coordination take 15 seconds of elapsed time. The three searches still consume 22 seconds of combined worker time.](/images/agent-systems/delegation-timing.svg)

## What the research says about adding workers

Anthropic reported a 90.2% improvement on its internal research evaluation when comparing a Claude Opus 4 lead with Claude Sonnet 4 subagents against single-agent Claude Opus 4. That comparison changes both coordination and the resources available to solve the task. It demonstrates a useful configuration for that workload. A controlled scaling study reported large gains on some decomposable tasks and large losses on sequential planning, while a separate failure study documents faults in specification, coordination, and verification. Together these suggest testing the structure of the task before standardizing on the number of agents. [Anthropic research system](https://www.anthropic.com/research/multi-agent-research-system) · [Scaling agent systems](https://arxiv.org/abs/2512.08296) · [Why multi-agent systems fail](https://arxiv.org/abs/2503.13657)

For the research system, I would label queries as independent evidence gathering or dependent investigation before running the experiment. Compare one loop, fixed fan-out, and lead-led delegation with the same model checkpoint, tools, corpus, and total resource cap. Test a cheaper worker model in a separate deployment comparison. If responsiveness matters most, also compare under a shared deadline. Measure citation support, duplicate retrieval, verification effort, and tail latency. A lead that delegates when the work is separable should show its advantage in which tasks it chooses to split. [Part 3](/posts/agent-systems-rag-evaluation/) looks at how to measure a related decision: showing the model more evidence.
