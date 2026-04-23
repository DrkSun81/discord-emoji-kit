/**
 * @name EmojiKit
 * @author EmojiKit Contributors
 * @description Self-hosted custom emoji packs for Discord. Host your own or subscribe to others.
 * @version 1.0.0
 * @source https://github.com/your-repo/discord-emoji-kit
 * @updateUrl https://github.com/your-repo/discord-emoji-kit/raw/main/plugin/EmojiKit.plugin.js
 */

const { React, ReactDOM } = BdApi;
const { useState, useEffect, useRef, useCallback } = React;

// ── Constants ─────────────────────────────────────────────────────────────────
const PLUGIN_ID = "EmojiKit";
const DEFAULT_CONFIG = {
  packs: [],           // Array of { name, manifestUrl, apiKey?, localFolder?, emojis: [] }
  activePacks: [],     // Pack names that are enabled
  pickerSize: "medium",
  insertMode: "link",  // "link" or "image"
  setupComplete: false,
};

// ── Storage helpers ───────────────────────────────────────────────────────────
const loadConfig = () => {
  try {
    return Object.assign({}, DEFAULT_CONFIG, BdApi.Data.load(PLUGIN_ID, "config") || {});
  } catch {
    return { ...DEFAULT_CONFIG };
  }
};

const saveConfig = (cfg) => BdApi.Data.save(PLUGIN_ID, "config", cfg);

// ── CSS ───────────────────────────────────────────────────────────────────────
const STYLES = `
  /* EmojiKit Picker Button */
  .ek-btn {
    width: 24px;
    height: 24px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
    transition: background 0.15s;
    color: var(--interactive-normal);
    margin: 0 2px;
  }
  .ek-btn:hover {
    background: var(--background-modifier-hover);
    color: var(--interactive-hover);
  }
  .ek-btn svg { pointer-events: none; }

  /* Picker panel */
  .ek-picker {
    position: fixed;
    z-index: 10000;
    width: 360px;
    max-height: 480px;
    background: var(--background-floating);
    border: 1px solid var(--background-modifier-accent);
    border-radius: 8px;
    box-shadow: var(--elevation-high);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    font-family: var(--font-primary);
  }

  .ek-picker-header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    background: var(--background-secondary);
    border-bottom: 1px solid var(--background-modifier-accent);
  }

  .ek-search {
    flex: 1;
    background: var(--input-background);
    border: 1px solid var(--input-background);
    border-radius: 4px;
    color: var(--text-normal);
    font-size: 13px;
    padding: 4px 8px;
    outline: none;
  }
  .ek-search:focus { border-color: var(--brand-experiment); }

  .ek-pack-tabs {
    display: flex;
    gap: 4px;
    padding: 6px 10px;
    background: var(--background-secondary);
    border-bottom: 1px solid var(--background-modifier-accent);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .ek-pack-tabs::-webkit-scrollbar { display: none; }

  .ek-pack-tab {
    padding: 2px 10px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    background: var(--background-modifier-hover);
    color: var(--text-muted);
    border: 1px solid transparent;
    transition: all 0.1s;
  }
  .ek-pack-tab:hover { color: var(--text-normal); }
  .ek-pack-tab.active {
    background: var(--brand-experiment);
    color: white;
    border-color: var(--brand-experiment-560);
  }

  .ek-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, 40px);
    gap: 2px;
    padding: 8px;
    overflow-y: auto;
    flex: 1;
  }

  .ek-emoji-item {
    width: 40px;
    height: 40px;
    border-radius: 4px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    transition: background 0.1s;
  }
  .ek-emoji-item:hover { background: var(--background-modifier-hover); }
  .ek-emoji-item img {
    width: 32px;
    height: 32px;
    object-fit: contain;
    border-radius: 2px;
  }

  /* Tooltip */
  .ek-emoji-item .ek-tooltip {
    display: none;
    position: absolute;
    bottom: calc(100% + 4px);
    left: 50%;
    transform: translateX(-50%);
    background: var(--background-floating);
    border: 1px solid var(--background-modifier-accent);
    color: var(--text-normal);
    font-size: 11px;
    padding: 2px 6px;
    border-radius: 4px;
    white-space: nowrap;
    z-index: 1;
    pointer-events: none;
  }
  .ek-emoji-item:hover .ek-tooltip { display: block; }

  .ek-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 32px 16px;
    color: var(--text-muted);
    font-size: 13px;
    text-align: center;
  }

  .ek-footer {
    padding: 6px 10px;
    background: var(--background-secondary);
    border-top: 1px solid var(--background-modifier-accent);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    color: var(--text-muted);
  }

  /* Setup Wizard / Settings modal */
  .ek-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0,0,0,0.7);
    z-index: 10001;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ek-modal {
    background: var(--background-primary);
    border-radius: 8px;
    width: 520px;
    max-height: 80vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: var(--elevation-high);
    font-family: var(--font-primary);
  }

  .ek-modal-header {
    padding: 16px 20px;
    background: var(--background-secondary);
    border-bottom: 1px solid var(--background-modifier-accent);
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .ek-modal-header h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--header-primary);
  }

  .ek-modal-body {
    padding: 20px;
    overflow-y: auto;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .ek-section-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--header-secondary);
    margin-bottom: 6px;
  }

  .ek-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .ek-field label {
    font-size: 13px;
    font-weight: 500;
    color: var(--header-secondary);
  }
  .ek-input {
    background: var(--input-background);
    border: 1px solid var(--input-background);
    border-radius: 4px;
    color: var(--text-normal);
    font-size: 14px;
    padding: 8px 10px;
    outline: none;
    width: 100%;
    box-sizing: border-box;
  }
  .ek-input:focus { border-color: var(--brand-experiment); }
  .ek-input.error { border-color: var(--status-danger); }

  .ek-hint {
    font-size: 12px;
    color: var(--text-muted);
  }

  .ek-btn-primary {
    background: var(--brand-experiment);
    color: white;
    border: none;
    border-radius: 4px;
    padding: 8px 16px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s;
  }
  .ek-btn-primary:hover { background: var(--brand-experiment-560); }
  .ek-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }

  .ek-btn-danger {
    background: var(--status-danger);
    color: white;
    border: none;
    border-radius: 4px;
    padding: 6px 12px;
    font-size: 13px;
    cursor: pointer;
    border-radius: 4px;
    transition: opacity 0.15s;
  }
  .ek-btn-danger:hover { opacity: 0.8; }

  .ek-btn-secondary {
    background: var(--background-modifier-hover);
    color: var(--text-normal);
    border: 1px solid var(--background-modifier-accent);
    border-radius: 4px;
    padding: 6px 12px;
    font-size: 13px;
    cursor: pointer;
    transition: background 0.15s;
  }
  .ek-btn-secondary:hover { background: var(--background-modifier-selected); }

  /* Pack cards */
  .ek-pack-card {
    background: var(--background-secondary);
    border: 1px solid var(--background-modifier-accent);
    border-radius: 6px;
    padding: 12px;
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .ek-pack-card-info { flex: 1; min-width: 0; }
  .ek-pack-card-info strong {
    display: block;
    font-size: 14px;
    color: var(--header-primary);
    margin-bottom: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ek-pack-card-info span {
    font-size: 12px;
    color: var(--text-muted);
  }

  .ek-pack-card-actions { display: flex; gap: 6px; align-items: center; flex-shrink: 0; }

  .ek-toggle {
    width: 40px;
    height: 22px;
    border-radius: 11px;
    background: var(--background-modifier-accent);
    position: relative;
    cursor: pointer;
    transition: background 0.2s;
    flex-shrink: 0;
  }
  .ek-toggle.on { background: var(--brand-experiment); }
  .ek-toggle::after {
    content: '';
    position: absolute;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: white;
    top: 3px;
    left: 3px;
    transition: transform 0.2s;
  }
  .ek-toggle.on::after { transform: translateX(18px); }

  .ek-status {
    font-size: 12px;
    padding: 6px 10px;
    border-radius: 4px;
    margin-top: 4px;
  }
  .ek-status.success { background: rgba(59,165,93,0.15); color: var(--status-positive); }
  .ek-status.error { background: rgba(237,66,69,0.15); color: var(--status-danger); }
  .ek-status.loading { background: var(--background-modifier-hover); color: var(--text-muted); }

  .ek-modal-footer {
    padding: 12px 20px;
    background: var(--background-secondary);
    border-top: 1px solid var(--background-modifier-accent);
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  /* Upload drop zone */
  .ek-dropzone {
    border: 2px dashed var(--background-modifier-accent);
    border-radius: 6px;
    padding: 24px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
    color: var(--text-muted);
    font-size: 13px;
  }
  .ek-dropzone:hover, .ek-dropzone.drag-over {
    border-color: var(--brand-experiment);
    background: rgba(88,101,242,0.05);
    color: var(--text-normal);
  }

  .ek-progress-bar {
    height: 4px;
    background: var(--background-modifier-accent);
    border-radius: 2px;
    overflow: hidden;
  }
  .ek-progress-bar-fill {
    height: 100%;
    background: var(--brand-experiment);
    transition: width 0.3s;
  }
`;

// ── Fetch helpers ─────────────────────────────────────────────────────────────
const fetchManifest = async (manifestUrl) => {
  const res = await fetch(manifestUrl, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

const apiRequest = async (baseUrl, apiKey, method, path, body) => {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
};

const uploadFiles = async (baseUrl, apiKey, files, onProgress) => {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${baseUrl}/api/emojis`);
    xhr.setRequestHeader("Authorization", `Bearer ${apiKey}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        try {
          reject(new Error(JSON.parse(xhr.responseText).error || `HTTP ${xhr.status}`));
        } catch {
          reject(new Error(`HTTP ${xhr.status}`));
        }
      }
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(formData);
  });
};

// ── React Components ──────────────────────────────────────────────────────────

// Toggle switch
const Toggle = ({ on, onChange }) =>
  React.createElement("div", {
    className: `ek-toggle${on ? " on" : ""}`,
    onClick: () => onChange(!on),
  });

// Status message
const Status = ({ type, message }) =>
  message
    ? React.createElement("div", { className: `ek-status ${type}` }, message)
    : null;

// Individual pack card in settings
const PackCard = ({ pack, isActive, onToggle, onDelete, onRefresh, isOwned }) => {
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus] = useState(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    setStatus({ type: "loading", message: "Refreshing pack..." });
    try {
      await onRefresh(pack);
      setStatus({ type: "success", message: `Loaded ${pack.emojis?.length || 0} emojis` });
    } catch (e) {
      setStatus({ type: "error", message: e.message });
    } finally {
      setRefreshing(false);
      setTimeout(() => setStatus(null), 3000);
    }
  };

  return React.createElement(
    "div",
    { className: "ek-pack-card" },
    React.createElement(
      "div",
      { className: "ek-pack-card-info" },
      React.createElement("strong", null, pack.name || pack.manifestUrl),
      React.createElement(
        "span",
        null,
        `${pack.emojis?.length || 0} emojis`,
        pack.author ? ` · by ${pack.author}` : "",
        isOwned ? " · Hosted by you" : ""
      ),
      status && React.createElement(Status, status)
    ),
    React.createElement(
      "div",
      { className: "ek-pack-card-actions" },
      React.createElement(
        "button",
        {
          className: "ek-btn-secondary",
          onClick: handleRefresh,
          disabled: refreshing,
          title: "Refresh emoji list",
        },
        refreshing ? "..." : "↺"
      ),
      React.createElement(
        "button",
        {
          className: "ek-btn-danger",
          onClick: () => onDelete(pack),
          title: "Remove pack",
        },
        "✕"
      ),
      React.createElement(Toggle, { on: isActive, onChange: () => onToggle(pack) })
    )
  );
};

// Add pack form - supports both remote manifest URLs and owned packs
const AddPackForm = ({ onAdd, onClose }) => {
  const [mode, setMode] = useState("subscribe"); // "subscribe" | "own"
  const [manifestUrl, setManifestUrl] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubscribe = async () => {
    if (!manifestUrl.trim()) return;
    setLoading(true);
    setStatus({ type: "loading", message: "Fetching pack info..." });
    try {
      const manifest = await fetchManifest(manifestUrl.trim());
      onAdd({
        name: manifest.name,
        description: manifest.description,
        author: manifest.author,
        manifestUrl: manifestUrl.trim(),
        emojis: manifest.emojis || [],
        isOwned: false,
      });
      onClose();
    } catch (e) {
      setStatus({ type: "error", message: `Failed: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  const handleOwnPack = async () => {
    if (!baseUrl.trim() || !apiKey.trim()) return;
    setLoading(true);
    setStatus({ type: "loading", message: "Connecting to your server..." });
    try {
      const clean = baseUrl.trim().replace(/\/$/, "");
      const manifest = await fetchManifest(`${clean}/manifest.json`);
      onAdd({
        name: manifest.name,
        description: manifest.description,
        author: manifest.author,
        manifestUrl: `${clean}/manifest.json`,
        baseUrl: clean,
        apiKey: apiKey.trim(),
        emojis: manifest.emojis || [],
        isOwned: true,
      });
      onClose();
    } catch (e) {
      setStatus({ type: "error", message: `Failed: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  return React.createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 12 } },
    // Mode tabs
    React.createElement(
      "div",
      { style: { display: "flex", gap: 8 } },
      ["subscribe", "own"].map((m) =>
        React.createElement(
          "button",
          {
            key: m,
            className: mode === m ? "ek-btn-primary" : "ek-btn-secondary",
            onClick: () => setMode(m),
            style: { flex: 1 },
          },
          m === "subscribe" ? "Subscribe to a Pack" : "Connect My Server"
        )
      )
    ),

    mode === "subscribe"
      ? React.createElement(
          React.Fragment,
          null,
          React.createElement(
            "div",
            { className: "ek-field" },
            React.createElement("label", null, "Manifest URL"),
            React.createElement("input", {
              className: "ek-input",
              placeholder: "https://emojis.example.com/manifest.json",
              value: manifestUrl,
              onChange: (e) => setManifestUrl(e.target.value),
            }),
            React.createElement(
              "span",
              { className: "ek-hint" },
              "Ask the pack owner for their manifest URL, or find packs in the EmojiKit community."
            )
          ),
          React.createElement(
            "button",
            {
              className: "ek-btn-primary",
              onClick: handleSubscribe,
              disabled: loading || !manifestUrl.trim(),
            },
            loading ? "Loading..." : "Subscribe"
          )
        )
      : React.createElement(
          React.Fragment,
          null,
          React.createElement(
            "div",
            { className: "ek-field" },
            React.createElement("label", null, "Your Server URL"),
            React.createElement("input", {
              className: "ek-input",
              placeholder: "https://emojis.yourdomain.com",
              value: baseUrl,
              onChange: (e) => setBaseUrl(e.target.value),
            })
          ),
          React.createElement(
            "div",
            { className: "ek-field" },
            React.createElement("label", null, "API Key"),
            React.createElement("input", {
              className: "ek-input",
              type: "password",
              placeholder: "Your API key from .env",
              value: apiKey,
              onChange: (e) => setApiKey(e.target.value),
            }),
            React.createElement(
              "span",
              { className: "ek-hint" },
              "This is the API_KEY from your server's .env file. It's stored locally on your machine."
            )
          ),
          React.createElement(
            "button",
            {
              className: "ek-btn-primary",
              onClick: handleOwnPack,
              disabled: loading || !baseUrl.trim() || !apiKey.trim(),
            },
            loading ? "Connecting..." : "Connect Server"
          )
        ),

    React.createElement(Status, status || {})
  );
};

// Upload panel for owned packs
const UploadPanel = ({ pack, onRefresh }) => {
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState(null);
  const fileInputRef = useRef(null);

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return;
    const fileArr = Array.from(files);
    setUploading(true);
    setProgress(0);
    setStatus({ type: "loading", message: `Uploading ${fileArr.length} file(s)...` });

    try {
      const result = await uploadFiles(pack.baseUrl, pack.apiKey, fileArr, setProgress);
      const ok = result.uploaded.filter((r) => !r.error).length;
      const fail = result.uploaded.filter((r) => r.error).length;
      setStatus({
        type: fail > 0 ? "error" : "success",
        message: `Uploaded ${ok} emoji${ok !== 1 ? "s" : ""}${fail > 0 ? `, ${fail} failed` : ""}`,
      });
      await onRefresh(pack);
    } catch (e) {
      setStatus({ type: "error", message: e.message });
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  return React.createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 10 } },
    React.createElement(
      "div",
      {
        className: `ek-dropzone${dragOver ? " drag-over" : ""}`,
        onClick: () => fileInputRef.current?.click(),
        onDragOver: (e) => { e.preventDefault(); setDragOver(true); },
        onDragLeave: () => setDragOver(false),
        onDrop: (e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        },
      },
      uploading
        ? "Uploading..."
        : "Click or drag & drop images here to upload to your server"
    ),
    uploading &&
      React.createElement(
        "div",
        { className: "ek-progress-bar" },
        React.createElement("div", {
          className: "ek-progress-bar-fill",
          style: { width: `${Math.round(progress * 100)}%` },
        })
      ),
    React.createElement("input", {
      ref: fileInputRef,
      type: "file",
      multiple: true,
      accept: "image/png,image/gif,image/jpeg,image/webp",
      style: { display: "none" },
      onChange: (e) => handleFiles(e.target.files),
    }),
    React.createElement(Status, status || {})
  );
};

// Settings / setup modal
const SettingsModal = ({ config, onSave, onClose, isSetup }) => {
  const [cfg, setCfg] = useState({ ...config });
  const [view, setView] = useState("packs"); // "packs" | "add" | "upload"
  const [uploadTarget, setUploadTarget] = useState(null);

  const updateCfg = (patch) => setCfg((c) => ({ ...c, ...patch }));

  const handleAddPack = (pack) => {
    const packs = [...(cfg.packs || []), pack];
    const activePacks = [...(cfg.activePacks || []), pack.name];
    updateCfg({ packs, activePacks, setupComplete: true });
  };

  const handleDeletePack = (pack) => {
    updateCfg({
      packs: cfg.packs.filter((p) => p.manifestUrl !== pack.manifestUrl),
      activePacks: cfg.activePacks.filter((n) => n !== pack.name),
    });
  };

  const handleTogglePack = (pack) => {
    const active = cfg.activePacks || [];
    if (active.includes(pack.name)) {
      updateCfg({ activePacks: active.filter((n) => n !== pack.name) });
    } else {
      updateCfg({ activePacks: [...active, pack.name] });
    }
  };

  const handleRefreshPack = async (pack) => {
    const manifest = await fetchManifest(pack.manifestUrl);
    const updatedPack = { ...pack, emojis: manifest.emojis || [], name: manifest.name };
    updateCfg({
      packs: cfg.packs.map((p) =>
        p.manifestUrl === pack.manifestUrl ? updatedPack : p
      ),
    });
    return updatedPack;
  };

  const handleSave = () => {
    onSave(cfg);
    onClose();
  };

  const ownedPacks = (cfg.packs || []).filter((p) => p.isOwned);

  return React.createElement(
    "div",
    { className: "ek-modal-overlay", onClick: (e) => e.target === e.currentTarget && onClose() },
    React.createElement(
      "div",
      { className: "ek-modal" },

      // Header
      React.createElement(
        "div",
        { className: "ek-modal-header" },
        React.createElement(
          "h2",
          null,
          isSetup ? "🎉 Welcome to EmojiKit" : "⚙️ EmojiKit Settings"
        ),
        React.createElement(
          "button",
          { className: "ek-btn-secondary", onClick: onClose, style: { padding: "4px 8px" } },
          "✕"
        )
      ),

      // Body
      React.createElement(
        "div",
        { className: "ek-modal-body" },

        // Nav
        view !== "packs" &&
          React.createElement(
            "button",
            {
              className: "ek-btn-secondary",
              onClick: () => setView("packs"),
              style: { alignSelf: "flex-start" },
            },
            "← Back"
          ),

        view === "packs" &&
          React.createElement(
            React.Fragment,
            null,
            isSetup &&
              React.createElement(
                "p",
                { style: { color: "var(--text-normal)", fontSize: 14, margin: 0 } },
                "Add your first emoji pack to get started. You can subscribe to someone else's pack or connect your own self-hosted server."
              ),

            React.createElement("div", { className: "ek-section-title" }, "Your Emoji Packs"),

            (cfg.packs || []).length === 0
              ? React.createElement(
                  "div",
                  {
                    style: {
                      color: "var(--text-muted)",
                      fontSize: 13,
                      padding: "12px",
                      textAlign: "center",
                      background: "var(--background-secondary)",
                      borderRadius: 6,
                    },
                  },
                  "No packs added yet."
                )
              : (cfg.packs || []).map((pack) =>
                  React.createElement(PackCard, {
                    key: pack.manifestUrl,
                    pack,
                    isActive: (cfg.activePacks || []).includes(pack.name),
                    onToggle: handleTogglePack,
                    onDelete: handleDeletePack,
                    onRefresh: handleRefreshPack,
                    isOwned: pack.isOwned,
                  })
                ),

            React.createElement(
              "button",
              {
                className: "ek-btn-primary",
                onClick: () => setView("add"),
                style: { alignSelf: "flex-start" },
              },
              "+ Add Pack"
            ),

            // Upload section for owned packs
            ownedPacks.length > 0 &&
              React.createElement(
                React.Fragment,
                null,
                React.createElement("div", { className: "ek-section-title", style: { marginTop: 8 } }, "Upload Emojis"),
                ownedPacks.length === 1
                  ? React.createElement(UploadPanel, {
                      pack: ownedPacks[0],
                      onRefresh: handleRefreshPack,
                    })
                  : React.createElement(
                      React.Fragment,
                      null,
                      React.createElement(
                        "div",
                        {
                          style: {
                            display: "flex",
                            gap: 6,
                            flexWrap: "wrap",
                          },
                        },
                        ownedPacks.map((p) =>
                          React.createElement(
                            "button",
                            {
                              key: p.manifestUrl,
                              className:
                                uploadTarget?.manifestUrl === p.manifestUrl
                                  ? "ek-btn-primary"
                                  : "ek-btn-secondary",
                              onClick: () => setUploadTarget(p),
                            },
                            p.name
                          )
                        )
                      ),
                      uploadTarget &&
                        React.createElement(UploadPanel, {
                          pack: uploadTarget,
                          onRefresh: handleRefreshPack,
                        })
                    )
              ),

            // Share info
            (cfg.packs || []).some((p) => p.isOwned) &&
              React.createElement(
                "div",
                {
                  style: {
                    background: "var(--background-secondary)",
                    borderRadius: 6,
                    padding: "10px 12px",
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 4,
                  },
                },
                "📋 Share your pack with others: give them your manifest URL (",
                React.createElement(
                  "code",
                  { style: { color: "var(--text-normal)", fontSize: 12 } },
                  `${(cfg.packs.find((p) => p.isOwned) || {}).baseUrl || "your-url"}/manifest.json`
                ),
                ") and they can subscribe without needing your API key."
              )
          ),

        view === "add" && React.createElement(AddPackForm, { onAdd: handleAddPack, onClose: () => setView("packs") })
      ),

      // Footer
      view === "packs" &&
        React.createElement(
          "div",
          { className: "ek-modal-footer" },
          React.createElement(
            "button",
            { className: "ek-btn-secondary", onClick: onClose },
            "Cancel"
          ),
          React.createElement(
            "button",
            { className: "ek-btn-primary", onClick: handleSave },
            "Save"
          )
        )
    )
  );
};

// ── Emoji Picker ──────────────────────────────────────────────────────────────
const EmojiPicker = ({ packs, activePacks, position, onClose, onSelect }) => {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const pickerRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) onClose();
    };
    document.addEventListener("mousedown", handler, true);
    return () => document.removeEventListener("mousedown", handler, true);
  }, [onClose]);

  // Build emoji list from active packs
  const allEmojis = packs
    .filter((p) => activePacks.includes(p.name))
    .flatMap((p) => (p.emojis || []).map((e) => ({ ...e, packName: p.name })));

  const tabs = ["all", ...packs.filter((p) => activePacks.includes(p.name)).map((p) => p.name)];

  const filtered = allEmojis.filter((e) => {
    const matchesSearch = !search || e.name.toLowerCase().includes(search.toLowerCase());
    const matchesTab = activeTab === "all" || e.packName === activeTab;
    return matchesSearch && matchesTab;
  });

  // Smart position to stay in viewport
  const style = {
    left: Math.min(position.x, window.innerWidth - 380),
    top: position.y - 490 < 0 ? position.y + 30 : position.y - 490,
  };

  return React.createElement(
    "div",
    { className: "ek-picker", style, ref: pickerRef },

    // Search bar
    React.createElement(
      "div",
      { className: "ek-picker-header" },
      React.createElement("input", {
        className: "ek-search",
        placeholder: "Search emojis...",
        value: search,
        onChange: (e) => setSearch(e.target.value),
        autoFocus: true,
      })
    ),

    // Pack tabs
    tabs.length > 1 &&
      React.createElement(
        "div",
        { className: "ek-pack-tabs" },
        tabs.map((tab) =>
          React.createElement(
            "div",
            {
              key: tab,
              className: `ek-pack-tab${activeTab === tab ? " active" : ""}`,
              onClick: () => setActiveTab(tab),
            },
            tab === "all" ? "All" : tab
          )
        )
      ),

    // Grid
    filtered.length > 0
      ? React.createElement(
          "div",
          { className: "ek-grid" },
          filtered.map((emoji) =>
            React.createElement(
              "div",
              {
                key: `${emoji.packName}-${emoji.name}`,
                className: "ek-emoji-item",
                onClick: () => onSelect(emoji),
                title: emoji.name,
              },
              React.createElement("img", {
                src: emoji.url,
                alt: emoji.name,
                loading: "lazy",
                onError: (e) => { e.target.style.opacity = "0.3"; },
              }),
              React.createElement("div", { className: "ek-tooltip" }, `:${emoji.name}:`)
            )
          )
        )
      : React.createElement(
          "div",
          { className: "ek-empty" },
          allEmojis.length === 0
            ? React.createElement(
                React.Fragment,
                null,
                React.createElement("span", { style: { fontSize: 32 } }, "📦"),
                "No emoji packs active.",
                React.createElement("span", null, "Open EmojiKit settings to add packs.")
              )
            : React.createElement(
                React.Fragment,
                null,
                React.createElement("span", { style: { fontSize: 32 } }, "🔍"),
                `No emojis matching "${search}"`
              )
        ),

    // Footer
    React.createElement(
      "div",
      { className: "ek-footer" },
      React.createElement(
        "span",
        null,
        `${filtered.length} emoji${filtered.length !== 1 ? "s" : ""}`
      ),
      React.createElement(
        "span",
        { style: { cursor: "pointer", color: "var(--brand-experiment)" } },
        "EmojiKit"
      )
    )
  );
};

// ── Plugin ────────────────────────────────────────────────────────────────────
module.exports = class EmojiKit {
  constructor() {
    this.config = loadConfig();
    this._pickerContainer = null;
    this._settingsContainer = null;
    this._pickerOpen = false;
  }

  getName() { return "EmojiKit"; }
  getDescription() { return "Self-hosted custom emoji packs. Host your own or subscribe to others."; }
  getVersion() { return "1.0.0"; }
  getAuthor() { return "EmojiKit Contributors"; }

  start() {
    BdApi.injectCSS(PLUGIN_ID, STYLES);
    this._injectButton();

    if (!this.config.setupComplete) {
      setTimeout(() => this._openSettings(true), 1000);
    }
  }

  stop() {
    BdApi.clearCSS(PLUGIN_ID);
    this._removeButton();
    this._closePicker();
    this._closeSettings();
  }

  // Inject the EmojiKit button into the chat bar
  _injectButton() {
    this._observer = new MutationObserver(() => this._tryInjectButton());
    this._observer.observe(document.body, { childList: true, subtree: true });
    this._tryInjectButton();
  }

  _tryInjectButton() {
    // Look for the Discord chat bar buttons area
    const chatBar = document.querySelector('[class*="channelTextArea"]');
    if (!chatBar || document.getElementById("ek-btn")) return;

    const buttonsArea = chatBar.querySelector('[class*="buttons"]');
    if (!buttonsArea) return;

    const container = document.createElement("div");
    container.id = "ek-btn";

    ReactDOM.render(
      React.createElement("div", {
        className: "ek-btn",
        title: "EmojiKit",
        onClick: (e) => this._togglePicker(e),
      },
        React.createElement("svg", {
          width: 20,
          height: 20,
          viewBox: "0 0 24 24",
          fill: "currentColor",
        },
          React.createElement("path", {
            d: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm2.5-6H6.5C7 7.5 9.24 6 12 6s5 1.5 5.5 4.5z"
          })
        )
      ),
      container
    );

    buttonsArea.insertBefore(container, buttonsArea.firstChild);
  }

  _removeButton() {
    this._observer?.disconnect();
    const btn = document.getElementById("ek-btn");
    if (btn) { ReactDOM.unmountComponentAtNode(btn); btn.remove(); }
  }

  _togglePicker(e) {
    if (this._pickerOpen) {
      this._closePicker();
    } else {
      this._openPicker(e);
    }
  }

  _openPicker(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const position = { x: rect.left, y: rect.top };

    if (!this._pickerContainer) {
      this._pickerContainer = document.createElement("div");
      this._pickerContainer.id = "ek-picker-root";
      document.body.appendChild(this._pickerContainer);
    }

    this._pickerOpen = true;

    ReactDOM.render(
      React.createElement(EmojiPicker, {
        packs: this.config.packs || [],
        activePacks: this.config.activePacks || [],
        position,
        onClose: () => this._closePicker(),
        onSelect: (emoji) => this._insertEmoji(emoji),
      }),
      this._pickerContainer
    );
  }

  _closePicker() {
    this._pickerOpen = false;
    if (this._pickerContainer) {
      ReactDOM.unmountComponentAtNode(this._pickerContainer);
    }
  }

  _insertEmoji(emoji) {
    this._closePicker();

    // Find the chat input
    const input = document.querySelector('[class*="slateContainer"] [contenteditable="true"]');
    if (!input) return;

    // Insert as a URL that Discord will render as an image
    const url = emoji.url;

    // Use execCommand to insert at cursor position
    input.focus();
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(url + " ");
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.setEndAfter(textNode);
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      document.execCommand("insertText", false, url + " ");
    }

    // Trigger React's synthetic event system so Discord registers the change
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLElement.prototype, "innerHTML"
    )?.set;
    if (nativeInputValueSetter) {
      nativeInputValueSetter.call(input, input.innerHTML);
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  _openSettings(isSetup = false) {
    if (!this._settingsContainer) {
      this._settingsContainer = document.createElement("div");
      this._settingsContainer.id = "ek-settings-root";
      document.body.appendChild(this._settingsContainer);
    }

    ReactDOM.render(
      React.createElement(SettingsModal, {
        config: this.config,
        isSetup,
        onSave: (cfg) => {
          this.config = cfg;
          saveConfig(cfg);
        },
        onClose: () => this._closeSettings(),
      }),
      this._settingsContainer
    );
  }

  _closeSettings() {
    if (this._settingsContainer) {
      ReactDOM.unmountComponentAtNode(this._settingsContainer);
    }
  }

  getSettingsPanel() {
    const container = document.createElement("div");
    setTimeout(() => this._openSettings(false), 100);
    return container;
  }
};
