---
title: 'Model Compression - Practical Methods for Local Deployment'
date: 2025-07-24
permalink: /posts/2025/07/LLMPruner/
tags:
  - LLM compression
  - AI on edge
math: true
---

A smaller model file can fit on a device and still run slowly. It can also load successfully and run out of memory when the conversation grows. Those were practical questions in my [local assistant experiment](/posts/2024-4-4-chatbot/). Before choosing a compression method, work out what needs to get smaller: the model file, the peak memory footprint, or the time to generate an answer.

<span id="-focus-of-this-article"></span>

## Start with the limit you are hitting

| Limit | What to measure | What can reduce it |
|---|---|---|
| Model file or download | GGUF file sizes on disk, including all shards | Lower precision, smaller trained model, or a compressed architecture |
| Peak memory | Peak host and device memory at a specified prompt length, output length, and batch size | Smaller loaded weights, a different KV-cache format, shorter contexts, or smaller batches |
| Response time | Time to first token and steady generation rate at the same workload | A format with efficient kernels on the target backend, or a change that reduces the work it runs |

For eight billion weights, FP16 takes 16 GB and a hypothetical encoding that uses exactly four bits for every weight takes 4 GB. Those are decimal GB and **weight payloads**. Real files also encode scales, metadata, and tensors in other formats. At runtime the engine may map or copy weights, allocate temporary buffers, and keep a KV cache. The [KV-cache walkthrough](/posts/2024-5-30-kvcache/#kv-cache) and [inference systems post](/posts/2025-8-18-llmsys/#calculating-throughput) budget that cache separately. [llama.cpp quantization documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/quantize/README.md)

## Quantization

Weight-only quantization stores weights in a more compact representation. For an illustrative 32-weight block, packing each weight into four bits uses 16 bytes. Add one FP16 scale for the block and the 18-byte payload averages 4.5 bits per weight. The scale sets the range represented by those four-bit codes. It adds storage while letting each block choose its own range. This is the basic storage arithmetic for a Q4_0 block. File-level labels may describe mixtures of tensor encodings. [llama.cpp tensor encoding schemes](https://github.com/ggml-org/llama.cpp/wiki/Tensor-Encoding-Schemes)

Reducing weight traffic can speed up generation when the backend spends most of its time moving weights. Kernels may also spend time unpacking or dequantizing values. That cost depends on the encoding, hardware, and implementation. An encoding that wins at one batch size or on one backend can lose at another. Measure prompt processing and generation separately and evaluate quality on the intended inputs. [GPTQ](https://arxiv.org/abs/2210.17323) · [AWQ](https://arxiv.org/abs/2306.00978) · [llama-bench](https://github.com/ggml-org/llama.cpp/blob/master/tools/llama-bench/README.md)

<details>
<summary>Examples of quantization and fine-tuning methods</summary>

- **GPTQ** uses approximate second-order information to quantize weights while limiting layer-output reconstruction error. **AWQ** uses activation statistics to find and protect salient weights through channel scaling. Both illustrate weight-only approaches. [GPTQ](https://arxiv.org/abs/2210.17323) · [AWQ](https://arxiv.org/abs/2306.00978)
- **SmoothQuant** rescales the input channels and corresponding weights to make activation outliers easier to quantize. It targets eight-bit weights and activations. [SmoothQuant](https://arxiv.org/abs/2211.10438)
- **QLoRA** freezes a quantized base model and trains small adapters. That saves fine-tuning memory. Quantization-aware training instead includes quantization effects in training so trainable parameters can adapt to them. [QLoRA](https://arxiv.org/abs/2305.14314) · [Quantization-aware training](https://arxiv.org/abs/1712.05877)

</details>

<span id="-quantization-in-llamacpp-practical-methods-and-trade-offs"></span>

### Quantization in llama.cpp

Labels such as Q4_K_M describe a quantization preset, and an importance matrix is optional calibration input for supported quantization paths. Treat the preset, the source checkpoint, and the engine build as part of the test configuration. I would compare two candidate encodings of the same model with matching offload, thread, context, and batch settings. Check model-file size, peak memory, prompt and generation rates, then run a small task set before keeping the smaller file. [llama.cpp quantization documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/quantize/README.md) · [llama-bench](https://github.com/ggml-org/llama.cpp/blob/master/tools/llama-bench/README.md)

## Pruning

**Unstructured pruning** sets individual weights to zero. A runtime that loads the original dense tensor and uses dense matrix multiplication still pays for those positions. Smaller files or faster execution require a sparse representation and a kernel that can exploit the pattern. **Structured pruning** removes groups such as channels or whole layers. The resulting matrices can stay dense with smaller dimensions, provided the runtime supports the new shapes. [SparseGPT](https://arxiv.org/abs/2301.00774) · [LLM-Pruner](https://arxiv.org/abs/2305.11627)

<details>
<summary>How methods decide which weights to remove</summary>

### Magnitude-based pruning

A pure magnitude rule ranks weights by absolute value. Wanda multiplies $|w_{ij}|$ by the L2 norm of input feature $j$ across the calibration tokens, then ranks weights within each output row. That gives input features with larger aggregate activation norms more weight in the decision. [Wanda](https://arxiv.org/abs/2306.11695)

### Loss-based pruning

Loss-based methods use gradients or curvature to estimate the effect of deleting parameters. LLM-Pruner groups structurally dependent parameters, prunes groups, and uses LoRA to recover performance. The recovery step should be included when comparing its cost with an approach that changes weights without fine-tuning. [LLM-Pruner](https://arxiv.org/abs/2305.11627)

### Regularization-based pruning

Sheared LLaMA learns structured pruning masks under a constraint and then continues training. It is an example of a method with a training budget as well as an inference budget. [Sheared LLaMA](https://openreview.net/forum?id=09iOdaeOzp)

</details>

## Matrix Factorization

Approximate a dense $m$-by-$n$ weight matrix by factors of shape $m$-by-$k$ and $k$-by-$n$. At the same precision, the stored elements go from $mn$ to $k(m+n)$. For a square $4096$-by-$4096$ matrix with rank $1024$, that is 16.8 million elements versus 8.4 million. The usual execution uses two matrix multiplications, so speed also depends on how the backend schedules the operations and moves the intermediate. Evaluate reconstruction and downstream task quality at the chosen ranks. [ASVD](https://arxiv.org/abs/2312.05821) · [SVD-LLM](https://arxiv.org/abs/2403.07378)

## Architecture Simplification

Removing a Transformer block can eliminate its weights, its forward operations, and any KV state for that layer. The difficult part is choosing what can be removed while preserving behavior. ShortGPT ranks layers by how much they change the hidden representation. LLM-Streamline studies replacing groups of layers with smaller modules. Treat those results as evidence for their evaluated models and configurations. Check long-context behavior and downstream tasks before reusing a layer selection on a different model. [ShortGPT](https://arxiv.org/abs/2403.03853) · [LLM-Streamline](https://arxiv.org/abs/2403.19135)
