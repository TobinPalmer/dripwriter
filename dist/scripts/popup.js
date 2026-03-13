"use strict";
(() => {
  // src/types.ts
  var DEFAULT_SETTINGS = {
    text: "",
    wpm: 55,
    speedVariance: 35,
    typoRate: 8,
    detourRate: 4,
    breakFrequencySeconds: 45,
    breakMinSeconds: 5,
    breakMaxSeconds: 10
  };

  // src/popup.ts
  function requireElement(selector) {
    const element = document.querySelector(selector);
    if (!element) {
      throw new Error(`Missing popup element: ${selector}`);
    }
    return element;
  }
  var statusEl = requireElement("#status");
  var form = requireElement("#dripwriter-form");
  var diagnosticsButton = requireElement("#run-diagnostics");
  var stopButton = requireElement("#stop");
  var controls = {
    text: requireElement("#text"),
    wpm: requireElement("#wpm"),
    speedVariance: requireElement("#speed-variance"),
    typoRate: requireElement("#typo-rate"),
    detourRate: requireElement("#detour-rate"),
    breakFrequencySeconds: requireElement("#break-frequency-seconds"),
    breakMinSeconds: requireElement("#break-min-seconds"),
    breakMaxSeconds: requireElement("#break-max-seconds")
  };
  var outputs = {
    wpm: requireElement("#wpm-output"),
    speedVariance: requireElement("#speed-variance-output"),
    typoRate: requireElement("#typo-output"),
    detourRate: requireElement("#detour-output"),
    breakFrequencySeconds: requireElement("#break-frequency-output"),
    breakMinSeconds: requireElement("#break-min-output"),
    breakMaxSeconds: requireElement("#break-max-output")
  };
  function renderStatus(detail, state) {
    statusEl.textContent = detail;
    statusEl.dataset.state = state;
  }
  function readSettings() {
    return {
      text: controls.text.value,
      wpm: Number(controls.wpm.value),
      speedVariance: Number(controls.speedVariance.value),
      typoRate: Number(controls.typoRate.value),
      detourRate: Number(controls.detourRate.value),
      breakFrequencySeconds: Number(controls.breakFrequencySeconds.value),
      breakMinSeconds: Number(controls.breakMinSeconds.value),
      breakMaxSeconds: Number(controls.breakMaxSeconds.value)
    };
  }
  function writeSettings(settings) {
    controls.text.value = settings.text;
    controls.wpm.value = String(settings.wpm);
    controls.speedVariance.value = String(settings.speedVariance);
    controls.typoRate.value = String(settings.typoRate);
    controls.detourRate.value = String(settings.detourRate);
    controls.breakFrequencySeconds.value = String(settings.breakFrequencySeconds);
    controls.breakMinSeconds.value = String(settings.breakMinSeconds);
    controls.breakMaxSeconds.value = String(settings.breakMaxSeconds);
    syncOutputs();
  }
  function syncOutputs() {
    outputs.wpm.textContent = `${controls.wpm.value} WPM`;
    outputs.speedVariance.textContent = `${controls.speedVariance.value}%`;
    outputs.typoRate.textContent = `${controls.typoRate.value}%`;
    outputs.detourRate.textContent = `${controls.detourRate.value}%`;
    outputs.breakFrequencySeconds.textContent = `${controls.breakFrequencySeconds.value}s`;
    outputs.breakMinSeconds.textContent = `${controls.breakMinSeconds.value}s`;
    outputs.breakMaxSeconds.textContent = `${controls.breakMaxSeconds.value}s`;
  }
  async function persistSettings() {
    await chrome.storage.local.set({ dripwriterSettings: readSettings() });
  }
  async function loadSettings() {
    const stored = await chrome.storage.local.get({
      dripwriterSettings: DEFAULT_SETTINGS
    });
    const settings = { ...DEFAULT_SETTINGS, ...stored.dripwriterSettings };
    if (settings.breakMaxSeconds < settings.breakMinSeconds) {
      settings.breakMaxSeconds = settings.breakMinSeconds;
    }
    writeSettings(settings);
  }
  async function getActiveDocsTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url?.startsWith("https://docs.google.com/document/")) {
      return null;
    }
    return tab;
  }
  async function sendToActiveDoc(message) {
    const tab = await getActiveDocsTab();
    if (!tab?.id) {
      renderStatus("Open a Google Docs document tab before using Dripwriter.", "error");
      return null;
    }
    try {
      return await chrome.tabs.sendMessage(tab.id, message);
    } catch {
      renderStatus(
        "The Google Docs tab is open, but the page needs a refresh so the extension can attach.",
        "error"
      );
      return null;
    }
  }
  async function refreshStatus() {
    const response = await sendToActiveDoc({ type: "GET_STATUS" });
    if (!response) {
      return;
    }
    const state = response.status.running ? "running" : "idle";
    renderStatus(response.status.detail, state);
  }
  async function startTyping() {
    const settings = readSettings();
    if (!settings.text.trim()) {
      renderStatus("Paste some text into the extension first.", "error");
      return;
    }
    if (settings.breakMaxSeconds < settings.breakMinSeconds) {
      settings.breakMaxSeconds = settings.breakMinSeconds;
      writeSettings(settings);
      await persistSettings();
    }
    const response = await sendToActiveDoc({ type: "START_DRIP", payload: settings });
    if (!response) {
      return;
    }
    renderStatus(response.status.detail, response.status.running ? "running" : "done");
    if (response.ok) {
      window.close();
    }
  }
  async function stopTyping() {
    const response = await sendToActiveDoc({ type: "STOP_DRIP" });
    if (!response) {
      renderStatus("Stopped locally.", "idle");
      return;
    }
    renderStatus(response.status.detail, "idle");
  }
  async function runDiagnostics() {
    const response = await sendToActiveDoc({ type: "RUN_DIAGNOSTICS" });
    if (!response) {
      return;
    }
    renderStatus(response.status.detail, response.status.running ? "running" : "done");
    if (response.ok) {
      window.close();
    }
  }
  form.addEventListener("input", () => {
    syncOutputs();
    void persistSettings();
  });
  form.addEventListener("change", () => {
    syncOutputs();
    void persistSettings();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void startTyping();
  });
  stopButton.addEventListener("click", () => {
    void stopTyping();
  });
  diagnosticsButton.addEventListener("click", () => {
    void runDiagnostics();
  });
  void loadSettings().then(refreshStatus);
})();
//# sourceMappingURL=popup.js.map
