export function createMcpManager({ settings, saveSettings, getTabs, invoke }) {
  settings.mcpServers = settings.mcpServers || [];
  const modal = document.createElement("div");
  modal.className = "modal hidden";
  modal.innerHTML =
    '<section class="modal-card wide mcp-manager">' +
      '<header class="modal-head"><span>MCP servers</span><button type="button" class="mcp-close">Close</button></header>' +
      '<div class="mcp-tools"></div><div class="mcp-list"></div>' +
      '<div class="mcp-editor"><h3 class="mcp-form-title">Add stdio server</h3>' +
        '<label><span>Name</span><input class="mcp-name" placeholder="desktop-commander"></label>' +
        '<label><span>Command</span><input class="mcp-command" placeholder="npx"></label>' +
        '<label><span>Arguments</span><textarea class="mcp-args" rows="3" placeholder="-y&#10;@wonderwhy-er/desktop-commander"></textarea></label>' +
        '<label><span>Environment JSON</span><textarea class="mcp-env" rows="2" placeholder="{}"></textarea></label>' +
        '<label><span>HTTP URL</span><input class="mcp-url" placeholder="Optional streamable HTTP URL"></label>' +
        '<label><span>HTTP headers JSON</span><textarea class="mcp-headers" rows="2" placeholder="{}"></textarea></label>' +
        '<div class="row"><button type="button" class="mcp-save primary">Add server</button><button type="button" class="mcp-cancel">Clear</button></div>' +
        '<p class="settings-note mcp-error"></p></div>' +
      '<p class="settings-note">Windows .cmd/.bat, npx and npm are launched via a hidden cmd.exe. FFmpeg is a local executable helper, not an MCP server; it is used to extract video frames.</p>' +
    '</section>';
  document.body.appendChild(modal);
  const list = modal.querySelector(".mcp-list");
  const tools = modal.querySelector(".mcp-tools");
  const q = (selector) => modal.querySelector(selector);
  let statuses = new Map();
  let editing = null;
  let ffmpegRow = null;

  const presets = [
    { name: "desktop-commander", command: "npx", args: ["-y", "@wonderwhy-er/desktop-commander"] },
    { name: "playwright", command: "npx", args: ["-y", "@playwright/mcp@latest"] },
  ];
  for (const preset of presets) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = "Add " + preset.name;
    button.addEventListener("click", () => {
      editing = null;
      q(".mcp-form-title").textContent = "Add " + preset.name;
      q(".mcp-name").value = preset.name;
      q(".mcp-command").value = preset.command;
      q(".mcp-args").value = preset.args.join("\n");
      q(".mcp-env").value = "{}";
      q(".mcp-url").value = "";
      q(".mcp-headers").value = "{}";
      q(".mcp-save").textContent = "Add server";
      q(".mcp-error").textContent = "";
    });
    tools.appendChild(button);
  }
  ffmpegRow = document.createElement("div");
  ffmpegRow.className = "mcp-tool-status";
  ffmpegRow.textContent = "FFmpeg helper: checking PATH…";
  tools.appendChild(ffmpegRow);

  async function refreshFfmpeg() {
    try {
      const available = await invoke("check_ffmpeg");
      ffmpegRow.textContent = "FFmpeg helper: " + (available ? "available in PATH" : "not found in PATH");
      ffmpegRow.classList.toggle("is-error", !available);
    } catch {
      ffmpegRow.textContent = "FFmpeg helper: unavailable";
      ffmpegRow.classList.add("is-error");
    }
  }
  function sync() {
    settings.mcpServersInitialized = true;
    saveSettings();
    for (const tab of getTabs()) {
      if (!tab.running || !tab.commands.includes("set_mcp_servers")) continue;
      if (tab.busy) {
        tab.mcpSyncPending = true;
        continue;
      }
      tab.mcpSyncPending = false;
      tab.send({ cmd: "set_mcp_servers", servers: settings.mcpServers });
    }
    render();
  }
  function render() {
    list.replaceChildren();
    if (!settings.mcpServers.length) {
      const empty = document.createElement("p");
      empty.className = "settings-note";
      empty.textContent = "No MCP servers configured.";
      list.appendChild(empty);
    }
    for (const server of settings.mcpServers) {
      const state = statuses.get(server.name) || { state: server.enabled === false ? "stopped" : "pending", tools: 0 };
      const row = document.createElement("div");
      row.className = "mcp-row";
      const copy = document.createElement("div");
      copy.className = "mcp-copy";
      const title = document.createElement("strong");
      title.textContent = server.name;
      const target = document.createElement("span");
      target.textContent = server.config?.url || [server.config?.command, ...(server.config?.args || [])].filter(Boolean).join(" ");
      const status = document.createElement("small");
      status.textContent = state.state + " · " + (state.tools || 0) + " tool(s)" + (state.error ? " · " + state.error : "");
      copy.append(title, target, status);
      const actions = document.createElement("div");
      actions.className = "mcp-actions";
      const label = document.createElement("label");
      label.className = "toggle-label";
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = server.enabled !== false;
      toggle.addEventListener("change", () => { server.enabled = toggle.checked; sync(); });
      label.append(toggle, document.createTextNode("On"));
      const edit = document.createElement("button");
      edit.textContent = "Edit";
      edit.addEventListener("click", () => loadEditor(server));
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        settings.mcpServers = settings.mcpServers.filter((item) => item.name !== server.name);
        statuses.delete(server.name);
        sync();
      });
      actions.append(label, edit, remove);
      row.append(copy, actions);
      list.appendChild(row);
    }
  }
  function loadEditor(server) {
    editing = server.name;
    q(".mcp-form-title").textContent = "Edit " + server.name;
    q(".mcp-name").value = server.name;
    q(".mcp-command").value = server.config.command || "";
    q(".mcp-args").value = (server.config.args || []).join("\n");
    q(".mcp-env").value = JSON.stringify(server.config.env || {}, null, 2);
    q(".mcp-url").value = server.config.url || "";
    q(".mcp-headers").value = JSON.stringify(server.config.headers || {}, null, 2);
    q(".mcp-save").textContent = "Save changes";
    q(".mcp-error").textContent = "";
  }
  function clearEditor() {
    editing = null;
    q(".mcp-form-title").textContent = "Add stdio server";
    q(".mcp-name").value = "";
    q(".mcp-command").value = "";
    q(".mcp-args").value = "";
    q(".mcp-env").value = "{}";
    q(".mcp-url").value = "";
    q(".mcp-headers").value = "{}";
    q(".mcp-save").textContent = "Add server";
    q(".mcp-error").textContent = "";
  }
  q(".mcp-save").addEventListener("click", () => {
    try {
      const name = q(".mcp-name").value.trim();
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error("Name may contain letters, digits, '-' and '_'.");
      const config = {
        command: q(".mcp-command").value.trim(),
        args: q(".mcp-args").value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
        env: JSON.parse(q(".mcp-env").value || "{}"),
        url: q(".mcp-url").value.trim() || null,
        headers: JSON.parse(q(".mcp-headers").value || "{}"),
      };
      if (!config.url && !config.command) throw new Error("Set a stdio command or an HTTP URL.");
      if (config.url) config.command = "";
      const next = { name, enabled: true, config };
      if (editing) {
        if (
          name !== editing
          && settings.mcpServers.some((server) => server.name === name)
        ) {
          throw new Error("That server name already exists.");
        }
        settings.mcpServers = settings.mcpServers.map((server) => server.name === editing ? next : server);
      } else {
        if (settings.mcpServers.some((server) => server.name === name)) {
          throw new Error("That server name already exists.");
        }
        settings.mcpServers.push(next);
      }
      clearEditor();
      sync();
    } catch (error) {
      q(".mcp-error").textContent = String(error);
    }
  });
  q(".mcp-cancel").addEventListener("click", clearEditor);
  q(".mcp-close").addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", (event) => { if (event.target === modal) modal.classList.add("hidden"); });
  render();
  refreshFfmpeg();

  return {
    updateStatus(items) {
      statuses = new Map((items || []).map((item) => [item.name, item]));
      render();
    },
    adopt(items) {
      if (!settings.mcpServersInitialized) {
        settings.mcpServers = (items || []).map((item) => ({ name: item.name, enabled: item.enabled, config: item.config }));
        settings.mcpServersInitialized = true;
        saveSettings();
      }
      this.updateStatus(items);
    },
    open(items) {
      if (items) this.adopt(items);
      modal.classList.remove("hidden");
      refreshFfmpeg();
    },
    getServers() { return settings.mcpServers; },
  };
}
