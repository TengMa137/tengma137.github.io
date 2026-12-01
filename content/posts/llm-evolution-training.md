---
title: "LLM Evolution, Part 2 · How a model learns from text, preferences, and outcomes"
date: 2026-12-01
math: true
description: "Derive next-token loss and trace how modern language models learn from demonstrations, comparisons, and executable feedback."
---

[Series archive](/archive/llm_evolution/) · [Part 1 · Architecture](/posts/llm-evolution-architecture/)

A coding assistant can complete an unfinished function, follow a request to change it, or run a test and revise its patch. Each response can come from the same kind of decoder. The difference is partly in what its training rewarded and partly in what its runtime lets it observe. To understand a modern training recipe, follow the evidence available at each stage. The first stage sees written continuations. Later stages may see demonstrations, choices between responses, or the result of executing an action.

## Pretraining · Where next-token loss comes from

Take a token sequence $x_1,\ldots,x_T$ preceded by a start token. The probability of the sequence is the product of successive conditional probabilities. If we fit the model by maximizing that probability, taking a negative logarithm turns the product into a sum to minimize. Dividing by $T$ yields the mean over predicted positions for this example. [GPT-3](https://arxiv.org/abs/2005.14165)

{{< math >}}
$$
p_\theta(x_{1:T}) = \prod_{t=1}^{T} p_\theta(x_t\mid x_{\lt t}),
\qquad
\mathcal L(\theta)
= -\frac{1}{T}\log p_\theta(x_{1:T})
= -\frac{1}{T}\sum_{t=1}^{T}\log p_\theta(x_t\mid x_{\lt t}).
$$
{{< /math >}}

Here $\theta$ denotes the weights and $p_\theta$ is the distribution after the vocabulary softmax. At a single position, the target distribution puts all its mass on the observed token. Its cross-entropy with the prediction is therefore the negative log probability of that token. Assigning the target probability $1/2$ costs about $0.693$ nats. Assigning it $1/4$ costs about $1.386$ nats. The loss is sensitive to confidently missing the observed continuation.

During training, the prefixes come from the dataset. A causal mask allows a batch of positions to be scored in parallel while preserving the conditioning in the equation. During generation, the model consumes its own chosen tokens and computes new probabilities as the prefix grows. That difference matters for agents. The input after the first tool call depends on the action the model actually chose. A response assembled from demonstrations alone offers limited evidence about how the model will recover from an unfamiliar observation. [Transformer](https://arxiv.org/abs/1706.03762) · [SWE-Gym](https://proceedings.mlr.press/v267/pan25g.html)

## The recipe includes the data, the budget, and the checkpoints

Filtering, deduplication, and mixture weights decide what the loss emphasizes before a GPU computes a gradient. Chinchilla varied model size and token count under training compute constraints. Its result gives a reason to consider the two together. A deployment with high inference volume can justify a different trade-off because the model pays its training bill once and its serving bill on every use. Parallelism addresses another part of the budget. Data parallelism divides examples, tensor parallelism divides operations inside a layer, and pipeline parallelism places groups of layers on different devices. Their communication and scheduling costs determine how effectively those devices are used. [Chinchilla](https://arxiv.org/abs/2203.15556) · [Megatron-LM](https://arxiv.org/abs/2104.04473)

Olmo 3 is a useful recipe to inspect because it releases checkpoints and training artifacts across stages. Compare base, intermediate, and post-trained checkpoints on the same held-out task, with the same prompt and evaluation. That reveals where behavior changed in the released pipeline. To attribute the change to a particular data source or objective, run a comparison that holds the other changes fixed. [Olmo 3](https://arxiv.org/abs/2512.13961)

## Post-training · What counts as a good response?

| Stage or method | What supplies the signal | What to inspect |
|---|---|---|
| Continued pretraining or midtraining | Text from a changed mixture, such as more code or longer sequences | Which data, context lengths, and number of updates changed |
| Supervised instruction tuning | A desired response or action sequence given an input | Which response tokens contribute to the loss and how representative the demonstrations are |
| Preference optimization | Human or model judgments comparing responses to the same input | Who supplied the preferences and what the comparison rubric rewards |
| Reinforcement learning with verifiable rewards | A checker, such as an answer matcher or executable test, scores a sampled output or trajectory | Which outcomes can earn a reward and which failures the checker misses |

InstructGPT demonstrates a pipeline with supervised demonstrations, a reward model fitted to human comparisons, and reinforcement learning against that reward. Direct preference optimization (DPO) uses preference pairs to optimize the policy directly against a reference policy. One way to read its objective is to compare how much the learned policy changes the odds of the preferred response over the rejected response relative to the reference. In both cases the preference data determine what the learner sees as better. [InstructGPT](https://proceedings.neurips.cc/paper_files/paper/2022/hash/b1efde53be364a73914f58805a001731-Abstract.html) · [DPO](https://arxiv.org/abs/2305.18290)

DeepSeek-R1-Zero explores reinforcement learning without an initial supervised fine-tuning stage. The released R1 uses a broader pipeline. DeepSeekMath describes group relative policy optimization (GRPO), which compares sampled completions for the same prompt and uses their relative rewards to form an advantage estimate. For four binary scores of 1, 0, 0, 0, the mean is 0.25. The centered scores are 0.75 for the success and −0.25 for each failure. If all four score zero, that centering yields no reward ranking within the group. This illustrates the baseline idea. The full method includes normalization and a clipped policy objective with a KL penalty. [DeepSeekMath](https://arxiv.org/abs/2402.03300) · [DeepSeek-R1](https://www.nature.com/articles/s41586-025-09422-z)

That example exposes a practical limitation. If the checker rewards a patch that passes a narrow test, the training signal can favor the patch even when it breaks behavior outside the test. A repository environment such as SWE-Gym supplies runnable tasks and trajectories for training and evaluation. A project can still require stronger evidence about edge cases or a different test at the final revision. The benchmark and the release process can use different oracles. [SWE-Gym](https://proceedings.mlr.press/v267/pan25g.html) · [OpenAI's coding benchmark audit](https://openai.com/index/separating-signal-from-noise-coding-evaluations/)

## What I would test next

To find out whether training improved recovery after a failed tool call, I would replay the same failed calls and their observations to two checkpoints, with the same harness and call budget, then let each attempt recovery. Then I would hold the checkpoint fixed and vary which observations the harness returns. Score recovery separately from final completion. The first comparison tests for a difference between checkpoints. The second tests whether the observation is useful under that policy. Together they are more informative than a single score for an agent stack.

[Part 3](/posts/llm-evolution-inference/) follows a fixed checkpoint into the serving system and shows where time and memory go during a request.
