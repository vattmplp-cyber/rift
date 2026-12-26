export function mountContextPopover(panel, tab, settings, saveSettings) {
  const button = panel.querySelector(".ctx");
  const popover = panel.querySelector(".context-popover");
  button.addEventListener("click", () => {
    const open = popover.classList.toggle("hidden") === false;
    button.setAttribute("aria-expanded", String(open));
  });
  const slider = panel.querySelector(".auto-compact-threshold");
  slider.value = String(Math.round(tab.autoCompactThreshold * 100));
  slider.addEventListener("change", (event) => {
    tab.autoCompactThreshold = Math.min(0.95, Math.max(0.50, Number(event.target.value) / 100));
    settings.autoCompactThreshold = tab.autoCompactThreshold;
    saveSettings();
    tab.send({ cmd: "set_auto_compact_threshold", value: tab.autoCompactThreshold });
    render(tab);
  });
  panel.querySelector(".btn-compact").addEventListener("click", () => {
    if (tab.running && !tab.busy && tab.commands.includes("compact")) tab.send({ cmd: "compact" });
  });

  function render(current) {
    const used = current.ctxUsed;
    const limit = current.ctxLimit;
    const usage = current.usage || {};
    const active = Number.isFinite(used) && limit > 0 && current.running;
    button.classList.toggle("hidden", !active);
    if (!active) {
      popover.classList.add("hidden");
      return;
    }
    const fmt = (value) => value >= 1000 ? (value / 1000).toFixed(1) + "k" : String(value);
    const pct = Math.round((used * 100) / limit);
    const exact = current.ctxSource === "exact";
    button.textContent = (exact ? "" : "~") + fmt(used) + " / " + fmt(limit) + " (" + pct + "%)";
    button.className = "ctx " + (pct >= 85 ? "ctx-high" : pct >= 60 ? "ctx-mid" : "ctx-low");
    button.setAttribute("data-tip", "Context window: " + (exact ? "provider-reported" : "estimated"));
    const q = (selector) => popover.querySelector(selector);
    q(".ctx-source").textContent = exact ? "Exact · provider usage" : "Estimated · calibrated";
    q(".ctx-used").textContent = (exact ? "" : "~") + Number(used).toLocaleString() + " / " + Number(limit).toLocaleString();
    const value = (n) => Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n).toLocaleString() : "—";
    q(".ctx-prompt").textContent = value(usage.prompt_tokens);
    q(".ctx-completion").textContent = value(usage.completion_tokens);
    q(".ctx-cache").textContent = value(usage.cache_hits);
    q(".ctx-reasoning").textContent = value(usage.reasoning_tokens);
    q(".ctx-speed").textContent = Number(usage.tokens_per_sec) > 0 ? Number(usage.tokens_per_sec).toFixed(1) + " tok/s" : "—";
    q(".auto-compact-value").textContent = Math.round(current.autoCompactThreshold * 100) + "%";
    slider.value = String(Math.round(current.autoCompactThreshold * 100));
    q(".btn-compact").disabled = current.busy || !current.commands.includes("compact");
  }
  return { render };
}
