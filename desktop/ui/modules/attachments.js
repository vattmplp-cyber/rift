const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp"]);
const VIDEO_EXT = new Set(["mp4", "mov", "mkv", "webm", "avi"]);
const imageData = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ""));
  reader.onerror = () => reject(reader.error || new Error("Clipboard image could not be read"));
  reader.readAsDataURL(file);
});
const extOf = (path) => path.split(/[\\/]/).pop().split(".").pop().toLowerCase();
const baseName = (path) => path.split(/[\\/]/).pop() || path;

export function mountAttachments(tab, panel, invoke, isActive) {
  const strip = panel.querySelector(".attachment-strip");
  const picker = panel.querySelector(".btn-attach");
  const items = [];
  let nextId = 1;

  function render() {
    strip.replaceChildren();
    strip.classList.toggle("hidden", items.length === 0);
    for (const item of items) {
      const chip = document.createElement("div");
      chip.className = "attachment-chip";
      chip.title = item.path || item.name;
      if (item.dataUrl) {
        const img = document.createElement("img");
        img.className = "attachment-thumb";
        img.alt = "";
        img.src = item.dataUrl;
        chip.appendChild(img);
      } else {
        const kind = document.createElement("span");
        kind.className = "attachment-kind";
        kind.textContent = item.kind === "video" ? "VIDEO" : "FILE";
        chip.appendChild(kind);
      }
      const label = document.createElement("span");
      label.className = "attachment-name";
      label.textContent = item.name + (item.pending ? " · loading" : "");
      chip.appendChild(label);
      if (item.kind === "video" && !item.pending) {
        const frames = document.createElement("button");
        frames.type = "button";
        frames.className = "attachment-frames";
        frames.textContent = "Витягти кадри";
        frames.disabled = item.extracting || item.framesDone;
        frames.addEventListener("click", async () => {
          item.extracting = true;
          render();
          try {
            const data = await invoke("extract_video_frames", { path: item.path });
            const available = Math.max(
              0,
              8 - items.filter((candidate) => candidate.dataUrl || candidate.pending && candidate.kind === "image").length
            );
            const frames = data.slice(0, available);
            for (let i = 0; i < frames.length; i++) {
              items.push({
                id: nextId++,
                name: item.name + " · frame " + (i + 1),
                kind: "image",
                dataUrl: frames[i],
                path: null,
              });
            }
            item.framesDone = true;
            tab.line("line-info", "Extracted " + frames.length + " frame(s) from " + item.name);
            if (frames.length < data.length) {
              tab.line("line-warn", "! Remaining frames were skipped because a turn can contain at most 8 images");
            }
          } catch (error) {
            tab.line("line-warn", "! " + error);
          } finally {
            item.extracting = false;
            render();
          }
        });
        chip.appendChild(frames);
      }
      if (item.error) {
        const warning = document.createElement("span");
        warning.className = "attachment-error";
        warning.textContent = "error";
        warning.title = item.error;
        chip.appendChild(warning);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "attachment-remove";
      remove.setAttribute("aria-label", "Remove attachment");
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        const at = items.findIndex((candidate) => candidate.id === item.id);
        if (at >= 0) items.splice(at, 1);
        render();
      });
      chip.appendChild(remove);
      strip.appendChild(chip);
    }
  }

  async function addPath(path) {
    if (!path || items.some((item) => item.path === path)) return;
    const ext = extOf(path);
    const name = baseName(path);
    if (IMAGE_EXT.has(ext)) {
      if (items.filter((item) => item.dataUrl || item.pending && item.kind === "image").length >= 8) {
        tab.line("line-warn", "! A turn can contain at most 8 images");
        return;
      }
      const item = { id: nextId++, name, path, kind: "image", pending: true };
      items.push(item);
      render();
      try {
        item.dataUrl = await invoke("read_image_attachment", { path });
      } catch (error) {
        item.kind = "file";
        item.error = String(error);
      } finally {
        item.pending = false;
        render();
      }
    } else {
      items.push({ id: nextId++, name, path, kind: VIDEO_EXT.has(ext) ? "video" : "file" });
      render();
    }
  }

  async function addClipboardImage(file) {
    if (!file || !/^image\/(png|jpeg|webp|gif|bmp)$/i.test(file.type || "")) return false;
    if (items.filter((item) => item.dataUrl || item.pending && item.kind === "image").length >= 8) {
      tab.line("line-warn", "! A turn can contain at most 8 images");
      return true;
    }
    if (file.size > 12 * 1024 * 1024) {
      tab.line("line-warn", "! Clipboard image exceeds the 12 MiB limit");
      return true;
    }
    try {
      const dataUrl = await imageData(file);
      items.push({ id: nextId++, name: "Clipboard image", kind: "image", dataUrl, path: null });
      render();
    } catch (error) {
      tab.line("line-warn", "! " + error);
    }
    return true;
  }

  picker.addEventListener("click", async () => {
    try {
      const paths = await invoke("pick_files");
      for (const path of paths || []) await addPath(path);
    } catch (error) {
      tab.line("line-warn", "! " + error);
    }
  });

  tab.input.addEventListener("paste", async (event) => {
    if (!event.clipboardData) return;
    const images = [...event.clipboardData.items]
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (!images.length) return;
    event.preventDefault();
    for (const file of images) await addClipboardImage(file);
  });

  const eventApi = window.__TAURI__ && window.__TAURI__.event;
  let unlistenDrop = null;
  let disposed = false;
  if (eventApi && eventApi.listen) {
    eventApi.listen("tauri://drag-drop", (event) => {
      if (!isActive()) return;
      const payload = event.payload || {};
      if (payload.type !== "drop" || !Array.isArray(payload.paths)) return;
      for (const path of payload.paths) addPath(path);
    }).then((unlisten) => {
      if (disposed) unlisten();
      else unlistenDrop = unlisten;
    }).catch(() => {});
  }

  return {
    addPath,
    clear() { items.splice(0, items.length); render(); },
    getPayload() {
      const images = items.filter((item) => item.dataUrl).map((item) => item.dataUrl);
      const paths = items.filter((item) => item.path);
      const notes = paths.length
        ? "\n\n[Local attachments; use tools to inspect these paths when needed]\n" +
          paths.map((item) => "- " + item.name + ": " + item.path).join("\n")
        : "";
      const imageNotes = items.filter((item) => item.dataUrl).map((item) => "- " + item.name + " (image attached)");
      return { images, suffix: notes + (imageNotes.length ? "\n\n[Images attached]\n" + imageNotes.join("\n") : "") };
    },
    dispose() {
      disposed = true;
      if (unlistenDrop) unlistenDrop();
      unlistenDrop = null;
    },
  };
}
