export function createSkillsManager({ settings, saveSettings, getTabs }) {
  const modal = document.createElement("div");
  modal.className = "modal hidden";
  modal.innerHTML = '<section class="modal-card wide skills-manager"><header class="modal-head"><span>Skills</span><button type="button" class="skills-close">Close</button></header><p class="settings-note">Enabled skills appear in the model catalogue and can be loaded on demand.</p><div class="skills-list"></div></section>';
  document.body.appendChild(modal);
  const list = modal.querySelector(".skills-list");
  let skills = [];

  function apply(name, enabled) {
    settings.disabledSkills = settings.disabledSkills || [];
    settings.disabledSkills = settings.disabledSkills.filter((item) => item !== name);
    if (!enabled) settings.disabledSkills.push(name);
    saveSettings();
    for (const tab of getTabs()) {
      if (
        tab.running
        && tab.commands.includes("set_skill_enabled")
        && tab.skills.some((skill) => skill.name === name)
      ) {
        tab.send({ cmd: "set_skill_enabled", name, enabled });
      }
    }
    render();
  }
  function render() {
    list.replaceChildren();
    if (!skills.length) {
      const empty = document.createElement("p");
      empty.className = "settings-note";
      empty.textContent = "No skills found in the project or user skills folders.";
      list.appendChild(empty);
      return;
    }
    for (const skill of skills) {
      const row = document.createElement("div");
      row.className = "skill-row";
      const copy = document.createElement("div");
      copy.className = "skill-copy";
      const title = document.createElement("strong");
      title.textContent = skill.name;
      const description = document.createElement("span");
      description.textContent = skill.description || "No description";
      const source = document.createElement("small");
      source.textContent = skill.source || "";
      copy.append(title, description, source);
      const label = document.createElement("label");
      label.className = "toggle-label";
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = !(settings.disabledSkills || []).includes(skill.name);
      toggle.addEventListener("change", () => apply(skill.name, toggle.checked));
      label.append(toggle, document.createTextNode("On"));
      row.append(copy, label);
      list.appendChild(row);
    }
  }

  modal.querySelector(".skills-close").addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", (event) => { if (event.target === modal) modal.classList.add("hidden"); });
  return {
    update(next) {
      skills = [...(next || [])].sort((a, b) => a.name.localeCompare(b.name));
      render();
    },
    open(next) {
      this.update(next);
      modal.classList.remove("hidden");
    },
  };
}
