---
title: "How LLMs evolved from GPT-3 to agent systems"
date: 2026-07-06
publishDate: 2026-12-01
description: "A reading map from decoder architecture and training to inference and tool-using systems."
---

[Series in the AI archive](/archive/ai_post/#llm-evolution)

In my [RAG evaluation](/posts/2026-4-26-agentsystem3/), one pipeline could ask for more evidence before writing an answer. The model generated a retrieval request. The surrounding program ran it and supplied the result in a new call. That one extra call raises four questions. What can fit in the model's context? What teaches it when to call a tool? What does another call cost? And what decides whether it can run?

## Architecture changed what a model can carry forward

The 2017 Transformer used attention in an encoder–decoder design for translation. GPT-3 used a decoder-only model and evaluated how task descriptions and examples in its prompt changed performance. That setup made the prefix an input the model could use to adapt its behavior on a particular request. Every additional token also became part of the serving workload. Later designs reduce how much information the server stores per token or how much of the earlier text each token has to read. [Transformer](https://arxiv.org/abs/1706.03762) · [GPT-3](https://arxiv.org/abs/2005.14165) · [GQA](https://aclanthology.org/2023.emnlp-main.298/) · [DeepSeek-V2](https://arxiv.org/abs/2405.04434) · [DeepSeek-V4](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro)

The important change is visible in the decoder. Attention determines which earlier positions can influence the current one and how their information reaches it. The feed-forward block transforms the current representation. Mixture-of-experts makes that block conditional so different tokens can use different subsets of weights. A model can combine sparse experts with dense attention, or change the attention without using experts. [Switch Transformers](https://jmlr.org/papers/v23/21-0998.html) · [DeepSeek-V3](https://arxiv.org/abs/2412.19437)

```mermaid
flowchart LR
    T["Text → token IDs"] --> E["Embeddings"]
    E --> A["Masked attention"]
    A --> F["Feed-forward block"]
    F --> V["Next-token scores"]
```

Attention and the feed-forward block repeat at each layer. Position information enters through the embeddings or attention, depending on the model.

## Training gave the model feedback about what to do

GPT-3 is a good starting point for understanding in-context learning. InstructGPT adds demonstrations and human feedback to train a model that better follows requests. DeepSeek-R1 shows how checkable outcomes can supply a reward for some reasoning tasks, and Olmo 3 exposes data and checkpoints across stages so a reader can trace a contemporary recipe. These are different kinds of evidence. A task with a verifiable answer provides a training signal for the answer it can check. A tool environment can also grade a sequence of actions. That makes the choice of test part of the training recipe. [GPT-3](https://arxiv.org/abs/2005.14165) · [InstructGPT](https://proceedings.neurips.cc/paper_files/paper/2022/hash/b1efde53be364a73914f58805a001731-Abstract.html) · [DeepSeek-R1](https://www.nature.com/articles/s41586-025-09422-z) · [Olmo 3](https://arxiv.org/abs/2512.13961) · [SWE-Gym](https://proceedings.mlr.press/v267/pan25g.html)

## Inference made repeated calls practical

A model server first processes the prompt, then generates successive tokens. FlashAttention changes how the attention calculation moves data through GPU memory. PagedAttention changes how the server allocates space for cached keys and values. Speculative decoding can use a draft model to propose several tokens that the target model verifies together. A reasoning system can also choose to spend more compute on candidates or verification. That last choice is about solving the task. The others address the cost of running the model. [FlashAttention](https://arxiv.org/abs/2205.14135) · [PagedAttention](https://arxiv.org/abs/2309.06180) · [Speculative decoding](https://proceedings.mlr.press/v202/leviathan23a.html) · [Test-time compute](https://proceedings.iclr.cc/paper_files/paper/2025/hash/1b623663fd9b874366f3ce019fdfdd44-Abstract-Conference.html)

## The harness made observations available for the next action

ReAct shows the basic loop. Generate an action, execute it in an environment, and return the observation. In the [research agent case study](/posts/2026-3-15-agentsystem2/), workers log source IDs and the system keeps the corresponding documents in a shared store. The historical synthesis call received summaries and a document catalog. Supplying the original spans at synthesis is another design decision. [Worker log](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/agents/research_agent.py#L170-L180) · [Synthesis inputs](https://github.com/TengMa137/localAgent/blob/7c3e30945c3c460702d24a34622cc40d9dc93064/run_agents.py#L302-L313) It depends on which state the system keeps, which identity can act, and when the system stops. A larger context window can make room for more evidence. Whether the right passage reaches the relevant call is still a design and evaluation question. [ReAct](https://arxiv.org/abs/2210.03629) · [Lost in the Middle](https://aclanthology.org/2024.tacl-1.9/) · [Anthropic's harness case study](https://www.anthropic.com/research/harness-design-long-running-apps)

## A reading path through the changes

| Question | What changed | Start with |
|---|---|---|
| What changed inside the model? | Designs store fewer bytes per token, read fewer positions, or use fewer weights for each token. | [Architecture](/posts/llm-evolution-architecture/) |
| How are the weights trained? | Training can use written text, worked examples, preferences, and results a program can check. | [Training](/posts/llm-evolution-training/) |
| Where does inference spend time? | Prompt processing and token generation have different costs. | [Inference](/posts/llm-evolution-inference/) |
| How does a model's output become an action? | A surrounding program checks the request, runs the tool, and gives its result back to the model. | [Agent harnesses](/posts/llm-evolution-agent-harnesses/) |

For a paper-first reading path, start with [GPT-3](https://arxiv.org/abs/2005.14165), [Llama 3](https://arxiv.org/abs/2407.21783), then [Olmo 3](https://arxiv.org/abs/2512.13961). Compare [DeepSeek-V4](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro) and [Gemma 4](https://arxiv.org/abs/2607.02770) for two 2026 designs.

