import {
  DEFAULT_SETTINGS,
  type DripwriterMessage,
  type DripwriterResponse,
  type DripwriterSettings
} from "./types";

type StatusState = "idle" | "running" | "error" | "done";

function requireElement<T extends Element>(selector: string) {
  const element = document.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing popup element: ${selector}`);
  }

  return element;
}

const statusEl = requireElement<HTMLElement>("#status");
const form = requireElement<HTMLFormElement>("#dripwriter-form");
const diagnosticsButton = requireElement<HTMLButtonElement>("#run-diagnostics");
const stopButton = requireElement<HTMLButtonElement>("#stop");

const controls = {
  text: requireElement<HTMLTextAreaElement>("#text"),
  wpm: requireElement<HTMLInputElement>("#wpm"),
  speedVariance: requireElement<HTMLInputElement>("#speed-variance"),
  typoRate: requireElement<HTMLInputElement>("#typo-rate"),
  detourRate: requireElement<HTMLInputElement>("#detour-rate"),
  breakFrequencySeconds: requireElement<HTMLInputElement>("#break-frequency-seconds"),
  breakMinSeconds: requireElement<HTMLInputElement>("#break-min-seconds"),
  breakMaxSeconds: requireElement<HTMLInputElement>("#break-max-seconds")
};

const outputs = {
  wpm: requireElement<HTMLOutputElement>("#wpm-output"),
  speedVariance: requireElement<HTMLOutputElement>("#speed-variance-output"),
  typoRate: requireElement<HTMLOutputElement>("#typo-output"),
  detourRate: requireElement<HTMLOutputElement>("#detour-output"),
  breakFrequencySeconds: requireElement<HTMLOutputElement>("#break-frequency-output"),
  breakMinSeconds: requireElement<HTMLOutputElement>("#break-min-output"),
  breakMaxSeconds: requireElement<HTMLOutputElement>("#break-max-output")
};

function renderStatus(detail: string, state: StatusState) {
  statusEl.textContent = detail;
  statusEl.dataset.state = state;
}

function readSettings(): DripwriterSettings {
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

function writeSettings(settings: DripwriterSettings) {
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
  const stored = await chrome.storage.local.get<{
    dripwriterSettings?: Partial<DripwriterSettings>;
  }>({
    dripwriterSettings: DEFAULT_SETTINGS
  });

  const settings = { ...DEFAULT_SETTINGS, ...stored.dripwriterSettings };

  if (settings.breakMaxSeconds < settings.breakMinSeconds) {
    settings.breakMaxSeconds = settings.breakMinSeconds;
  }

  writeSettings(settings);
}

async function getActiveDocsTab(): Promise<ChromeTab | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id || !tab.url?.startsWith("https://docs.google.com/document/")) {
    return null;
  }

  return tab;
}

async function sendToActiveDoc(message: DripwriterMessage): Promise<DripwriterResponse | null> {
  const tab = await getActiveDocsTab();

  if (!tab?.id) {
    renderStatus("Open a Google Docs document tab before using Dripwriter.", "error");
    return null;
  }

  try {
    return await chrome.tabs.sendMessage<DripwriterResponse>(tab.id, message);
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

  const state: StatusState = response.status.running ? "running" : "idle";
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
