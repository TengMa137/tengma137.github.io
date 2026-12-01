---
title: 'DIY - a multi-platform AI assistant'
date: 2024-04-03
---

I started with a chatbot on a laptop with 16 GB of RAM and 4 GB of VRAM. Then I tried a smaller language model and speech recognition on an old Xiaomi Mi 8. The laptop application could keep a conversation and search documents. The phone experiment used command-line programs to see which pieces could run on its CPU.

This is a record of the original builds and a way to repeat the measurement with a current runtime. The phone results below come from the old build.

## Build a local chatbot using LangChain

The laptop design had three jobs. The model generated tokens. The application assembled the prompt from the current question, conversation history, and any retrieved passages. The interface displayed the answer as tokens arrived. Keeping those roles separate made it possible to swap the model without changing how I stored chats.

```mermaid
flowchart TD
    Q["Question"] --> P["Assemble the prompt"]
    H["Conversation history"] --> P
    R["Retrieved document passages"] --> P
    P --> L["Local model runtime"]
    L --> A["Stream the answer"]
```

### Model

In the first prototype I tried a four-bit Vicuna 13B model in the older GGML file format. In a later version I exposed several models in a picker and used quantized models to work within the laptop's memory budget. [llama.cpp](https://github.com/ggml-org/llama.cpp) now documents GGUF for its model files. For a new run, choose a GGUF file supported by the runtime and a context limit the device actually has room for. The file size is a starting point for that budget. The [compression post](/posts/2025-7-28-compressllm/) explains the extra memory needed during inference. [llama.cpp model documentation](https://github.com/ggml-org/llama.cpp#obtaining-and-quantizing-models)

### LangChain

My 2024 code used LangChain's `ConversationChain` and conversation memory. The application stored earlier turns and formatted them as input each time. The prompt template also needed to match the model's expected chat format. `ConversationChain` is now deprecated. Treat its name here as a description of the old implementation when reading the experiment. [LangChain reference](https://reference.langchain.com/python/langchain-classic/chains/conversation/base/ConversationChain)

## Customize a local chatbot in Streamlit

![Screen recording of the local chatbot interface.](/images/img/chatbot/chatbot.gif)

### Loading LLMs

I used Streamlit for the picker and chat interface. A widget interaction reruns the script, so loading a model as an unconditional top-level step would reload it during normal use. I kept the loaded model handle in session state, and changed it when I selected a new model. Creating a separate runtime for each session keeps its model state separate. If sharing a loaded runtime globally, check its concurrency behavior first. [Streamlit caching and state](https://docs.streamlit.io/develop/concepts/architecture/caching) · [Streamlit session state](https://docs.streamlit.io/develop/api-reference/caching-and-state/st.session_state)

### Restore and clean chat history

I saved completed chats as timestamped text files and let the user reopen them. I also tried retrieving relevant past turns by vector similarity instead of appending the whole history. The saved conversation, the selected turns in the next prompt, and the model's internal KV cache are three different things. Clearing a prompt buffer alone leaves exported chats and indexes on disk. The text files remain readable to anyone with access to them.

### Chat over documents

For searchable PDFs I extracted text, split it into smaller passages, and retrieved useful chunks before asking the model to answer. For scanned PDFs I used [OCRmyPDF](https://ocrmypdf.readthedocs.io/) before text extraction with PyMuPDF. The historical pipeline used maximal marginal relevance for candidate selection, split the retrieved text again, and filtered redundant or weakly relevant passages. A useful way to debug a poor answer was to look at the passages that reached the prompt. If the extraction missed a table, the generation step had little chance of using it. See the [RAG evaluation](/posts/2026-4-26-agentsystem3/) for a later experiment that measures retrieval and answer quality separately.

### Extra tips

I used a token callback to append text to a Streamlit container. A streaming UI makes time to first token and pauses during generation visible. To keep the workflow local, check where each stage runs. An application can still send text to a remote embedding model, speech service, or document processor while generation stays on the device.

## Deploy LLMs on a phone with Arm chips

I tried the models on a Xiaomi Mi 8 (`dipper`) with 6 GB of RAM and 64 GB of storage. The phone ran Ubuntu Touch, and inference was CPU-only in my experiment. I built Arm executables on my x86 laptop for [llama.cpp](https://github.com/ggml-org/llama.cpp) and [whisper.cpp](https://github.com/ggml-org/whisper.cpp). I assembled a cross-toolchain with [crosstool-NG](https://crosstool-ng.github.io/docs/) and GCC 8.5, and the generated binaries expected a newer C++ runtime than the phone had. That mismatch made the target's libraries part of the build configuration. This was an experiment with a particular Ubuntu Touch image. The [UBports device page](https://devices.ubuntu-touch.io/device/dipper/) lists the device under old releases. [Xiaomi Mi 8 specifications](https://www.mi.com/uk/mi8/specs/)

Here are the informal rates I recorded. I kept prompt evaluation separate from output generation so a large difference in one phase would remain visible.

| Phone model trial | Prompt evaluation | Generation |
|---|---:|---:|
| Phi-3 Mini, four-bit | 1 token/s | 3 tokens/s |
| StableLM 1.6B, four-bit | 12 tokens/s | 7 tokens/s |
| [StableLM 2 Zephyr 1.6B, Q6_K](https://huggingface.co/newsletter/stablelm-2-zephyr-1_6b-Q6_K-GGUF) | 10 tokens/s | 6 tokens/s |

I preferred the Zephyr version for this use. The rates describe the old runs, with no matched prompt lengths, repeat counts, or thermal conditions recorded here. They show which configurations felt usable to me on that phone. They do not isolate the effect of quantization, model size, or fine-tuning.

For voice input I tried Whisper Tiny and Base. For speech output I built Piper with its phonemizer dependency. When running it alongside the model, I hit a threading error. Setting one inter-op thread worked around the error in that build. These were integration observations. The table measures the language model steps.

## Repeat the measurement with a current runtime

On a machine with a current llama.cpp build and a compatible GGUF model, the project's benchmark tool documents separate prompt-processing and generation workloads. For example, from a build with the executables in `build/bin`:

```sh
./build/bin/llama-bench -m /path/to/model.gguf -p 512 -n 128 -r 3
```

This sets a 512-token prompt test, a 128-token generation test, and three repetitions. I would record the model file, engine commit, device, offload and thread settings, available memory, and whether the device had already warmed up. Measure the interactive app separately if you care about time to first visible token or the cost of speech recognition, retrieval, and synthesis. [llama-bench documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/llama-bench/README.md) · [Inference from a systems perspective](/posts/2025-8-18-llmsys/)
