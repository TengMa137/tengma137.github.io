if (window.matchMedia("(max-width: 45rem)").matches) {
  document.querySelectorAll(".notebook-sidebar details, .notebook-outline details").forEach((panel) => {
    panel.open = false;
  });
}
