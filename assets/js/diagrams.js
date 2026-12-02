(() => {
  const diagrams = [...document.querySelectorAll('.markdown-diagram')];
  const mermaid = globalThis.mermaid;
  if (!mermaid) {
    diagrams.forEach(figure => { figure.querySelector('details').open = true; });
    return;
  }

  let renderedTheme;
  let rendering = Promise.resolve();
  function updateDiagrams() {
    rendering = rendering.then(async () => {
      const theme = document.body.classList.contains('colorscheme-dark') ? 'dark' : 'neutral';
      if (theme === renderedTheme) return;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme,
        fontFamily: 'system-ui, sans-serif',
        suppressErrorRendering: true,
      });

      for (const [index, figure] of diagrams.entries()) {
        const viewport = figure.querySelector('.diagram-viewport');
        const details = figure.querySelector('details');
        try {
          const { svg } = await mermaid.render(`article-diagram-${index}`, details.querySelector('code').textContent);
          viewport.innerHTML = svg;
          const image = viewport.querySelector('svg');
          const { width, height } = image.viewBox.baseVal;
          if (width && height) {
            image.style.maxWidth = 'none';
            image.style.width = `${width}px`;
            image.style.height = 'auto';
          }
          viewport.hidden = false;
        } catch {
          viewport.hidden = true;
          details.open = true;
        }
      }
      renderedTheme = theme;
    });
  }

  document.addEventListener('themeChanged', updateDiagrams);
  updateDiagrams();
})();
