---
title: "LLM Evolution, Part 3 · Where time and memory go when a model runs"
date: 2026-12-01
math: true
description: "Separate prompt processing, token streaming, cache allocation, and the compute a system spends solving a task."
---

[Series archive](/archive/llm_evolution/) · [Part 2 · Training](/posts/llm-evolution-training/)

In the [April RAG runs](/posts/2026-4-26-agentsystem3/), Zoom spent more time retrieving evidence than the flat lexical baseline. At the serving layer there are several ways that time could accumulate. A larger prompt costs more to process, a longer answer takes more decoding steps, and a retrieve-more loop can add both calls to the model and calls to the index. To improve the system, start with the clock you want to move.

## One request has two model workloads

During **prefill**, the server processes the input tokens and builds their KV cache. The causal mask still applies, but positions in the known input can be processed together within a layer. Prefill provides the logits for the first output token. During **decode**, the server feeds each chosen token back to predict the next one. Cached keys and values avoid recomputing earlier projections. A new query in dense attention still consults the earlier positions. Prefill often makes heavy use of parallel arithmetic, while decode at small batch sizes can spend much of its time moving weights and cache data. The balance changes with hardware, context length, and batch size. [FlashAttention](https://arxiv.org/abs/2205.14135) · [PagedAttention](https://arxiv.org/abs/2309.06180) · [Inference systems post](/posts/2025-8-18-llmsys/)

Record when the request starts and when tokens arrive. Let $t_0$ be the start time, and let $t_i$ be the time the client receives output token $i$. For a response of $N>1$ tokens, the first-token delay plus all subsequent gaps is the total model-response time observed at the client. If the transport sends chunks, measure token timestamps at the server or state that the client metric is chunk-based.

{{< math >}}
$$
\underbrace{t_N-t_0}_{\text{total}}
=
\underbrace{t_1-t_0}_{\text{time to first token}}
+
(N-1)\underbrace{\frac{t_N-t_1}{N-1}}_{\text{mean time per subsequent token}}.
$$
{{< /math >}}

With 101 output tokens, a 0.6-second time to first token, and a mean interval of 20 milliseconds thereafter, the stream finishes in 2.6 seconds. Cutting those intervals to 10 milliseconds brings it to 1.6 seconds. Cutting first-token delay to 0.3 seconds alone brings it to 2.3 seconds. On a request with just a few output tokens, the first-token delay can dominate. Measure aggregate output tokens per second separately. A configuration that serves more tokens per second under load can still lengthen an individual request's wait.

## Follow the bottleneck before choosing an optimization

| Technique | What it changes | What I would measure |
|---|---|---|
| FlashAttention | Tiles exact attention so intermediate data moves less between levels of GPU memory. | Time and peak memory for prefill across input lengths. [Dao et al.](https://arxiv.org/abs/2205.14135) |
| Paged KV cache and continuous batching | Cache blocks reduce allocation waste. Scheduling can admit new requests as others finish rather than waiting for a whole batch. | Tail latency and served tokens per second at fixed offered load. [Kwon et al.](https://arxiv.org/abs/2309.06180) |
| Weight quantization | Stores weights at lower precision, which can reduce weight memory and bandwidth. | Accuracy on the intended tasks, weight footprint, and speed with the actual kernel. [GPTQ](https://arxiv.org/abs/2210.17323) |
| Speculative decoding | A draft proposes a block of tokens and the target verifies the block. The acceptance and correction procedure can preserve the target distribution. | Accepted draft tokens per target step and end-to-end speed at fixed sampling settings. [Leviathan et al.](https://proceedings.mlr.press/v202/leviathan23a.html) |

Take the one-sequence example from [Part 1](/posts/llm-evolution-architecture/). At 128 KiB per cached token, an 8,192-token prefix has a 1 GiB KV payload. Sixteen such sequences need 16 GiB of payload if they share no prefix and all remain resident. That calculation excludes model weights, activations, and allocator overhead. Paged allocation can avoid reserving the full maximum for every sequence in advance. The bytes associated with live tokens still matter, and longer requests can consume capacity that would otherwise serve more users. [PagedAttention](https://arxiv.org/abs/2309.06180)

## Faster generation and more reasoning buy different things

Speculative decoding can make a given target distribution cheaper to sample. Test-time search can change the answer by asking the model for another candidate or using a verifier to choose among candidates. Snell and colleagues found that allocating inference-time compute based on problem difficulty helped in their math experiments. The result gives a reason to compare budget policies on the intended workload. A repository task with a weak checker can still reward the wrong patch, even when the system has time to produce dozens of candidates. [Speculative decoding](https://proceedings.mlr.press/v202/leviathan23a.html) · [Snell et al., ICLR 2025](https://proceedings.iclr.cc/paper_files/paper/2025/hash/1b623663fd9b874366f3ce019fdfdd44-Abstract-Conference.html) · [OpenAI's coding benchmark audit](https://openai.com/index/separating-signal-from-noise-coding-evaluations/)

## What I would measure next

For the research agent, I would time queueing and prefill where the server exposes them, then record decode, retrieval, and reranking separately. I would compare a fixed one-pass evidence budget against an adaptive budget that can request a second pass. Keep the same model and question set. Plot citation support against total latency and report median and tail latency alongside the call count. If the gains come mostly from a few hard questions, a routing policy can spend the second call on those questions while giving the rest a faster path. The question then becomes how to detect missing evidence before answering.

[Part 4](/posts/llm-evolution-agent-harnesses/) follows that decision out of the model server and into the harness.
