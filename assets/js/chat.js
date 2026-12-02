(() => {
  const widget = document.querySelector('[data-chat]');
  if (!widget) return;

  const launcher = widget.querySelector('.chat-launcher');
  const panel = widget.querySelector('.chat-panel');
  const close = widget.querySelector('.chat-close');
  const transcript = widget.querySelector('.chat-transcript');
  const status = widget.querySelector('.chat-status');
  const retry = widget.querySelector('.chat-retry');
  const form = widget.querySelector('.chat-form');
  const question = form.elements.question;
  const send = widget.querySelector('.chat-send');
  const messages = [];
  let pending = false;
  let failedTurn;

  function setStatus(message) {
    status.dataset.visible = String(Boolean(message));
    status.textContent = message;
  }

  launcher.addEventListener('click', () => {
    if (panel.open) {
      panel.close();
      return;
    }
    panel.show();
    launcher.setAttribute('aria-expanded', 'true');
    close.focus({ preventScroll: true });
  });
  close.addEventListener('click', () => panel.close());
  panel.addEventListener('close', () => {
    launcher.setAttribute('aria-expanded', 'false');
    launcher.focus({ preventScroll: true });
  });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      panel.close();
    }
  });

  function appendBubble(turn, label, className) {
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${className}`;
    const heading = document.createElement('strong');
    heading.className = 'chat-speaker';
    heading.textContent = label;
    const content = document.createElement('div');
    content.className = 'chat-text';
    bubble.append(heading, content);
    turn.append(bubble);
    return content;
  }

  function isFollowingLatest() {
    return transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 48;
  }

  function scrollToLatest() {
    transcript.scrollTop = transcript.scrollHeight;
  }

  function addSources(turn, sources) {
    const links = document.createElement('ul');
    for (const source of sources) {
      if (typeof source?.link !== 'string' || !source.link.trim()) continue;
      let url;
      try {
        url = new URL(source.link, location.origin);
      } catch {
        continue;
      }
      if (!['http:', 'https:'].includes(url.protocol)) continue;

      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = typeof source.heading === 'string' && source.heading.trim()
        ? source.heading : url.pathname;
      item.append(link);
      links.append(item);
    }
    if (!links.childElementCount) return;

    const details = document.createElement('details');
    details.className = 'chat-sources';
    details.open = true;
    const summary = document.createElement('summary');
    summary.textContent = widget.dataset.sources;
    details.append(summary, links);
    turn.append(details);
  }

  async function readAnswer(text, onDelta) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch('https://rag-ai-tutorial.mt18843011356.workers.dev/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, { role: 'user', content: text }],
          stream: true,
          rag: { enable: true, namespace: 'default', topK: 3 },
        }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error('Chat request failed');

      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      let answer = '';
      let sources = [];
      function readLine(line) {
        const payload = line.startsWith('data:') ? line.slice(5).trimStart() : line.trim();
        if (payload === '[DONE]') return true;
        if (!payload.startsWith('{')) return false;
        const frame = JSON.parse(payload);
        if (frame.error) throw new Error('Chat response failed');
        if (Array.isArray(frame.retrieval) && frame.retrieval.length) sources = frame.retrieval;
        const delta = frame.response ?? frame.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta) {
          answer += delta;
          onDelta(delta);
        }
        return false;
      }

      try {
        let finished = false;
        while (!finished) {
          const { value, done } = await reader.read();
          if (done) {
            if (buffer.trim()) readLine(buffer);
            break;
          }
          buffer += value;
          const lines = buffer.split('\n');
          buffer = lines.pop();
          finished = lines.some(line => readLine(line.trimEnd()));
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      if (!answer.trim()) throw new Error('Chat reply was empty');
      return { answer, sources };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function ask(turn, text) {
    pending = true;
    failedTurn = undefined;
    retry.hidden = true;
    send.disabled = true;
    setStatus(widget.dataset.thinking);
    let responseText;
    try {
      const { answer, sources } = await readAnswer(text, delta => {
        const following = isFollowingLatest();
        if (!responseText) {
          responseText = appendBubble(turn, launcher.textContent.trim(), 'chat-answer');
          responseText.append(document.createTextNode(''));
        }
        responseText.firstChild.appendData(delta);
        if (following) scrollToLatest();
      });
      const following = isFollowingLatest();
      addSources(turn, sources);
      if (following) scrollToLatest();
      messages.push({ role: 'user', content: text }, { role: 'assistant', content: answer });
      setStatus(widget.dataset.ready);
      status.dataset.visible = 'false';
    } catch {
      responseText?.parentElement.remove();
      failedTurn = { turn, text };
      setStatus(widget.dataset.failed);
      retry.hidden = false;
    } finally {
      pending = false;
      send.disabled = false;
    }
  }

  question.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = question.value.trim();
    if (!text || pending) return;

    const turn = document.createElement('div');
    turn.className = 'chat-turn';
    appendBubble(turn, widget.dataset.you, 'chat-user').textContent = text;
    transcript.append(turn);
    question.value = '';
    question.focus({ preventScroll: true });
    scrollToLatest();
    ask(turn, text);
  });
  retry.addEventListener('click', () => {
    if (!failedTurn || pending) return;
    question.focus({ preventScroll: true });
    ask(failedTurn.turn, failedTurn.text);
  });
})();
