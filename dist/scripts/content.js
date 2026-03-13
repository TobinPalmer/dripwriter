"use strict";
(() => {
  // src/types.ts
  var DEFAULT_SETTINGS = {
    text: "",
    wpm: 55,
    typoRate: 8,
    detourRate: 4,
    breakFrequencySeconds: 45,
    breakMinSeconds: 5,
    breakMaxSeconds: 10
  };

  // src/content.ts
  var keyboardRows = [
    { keys: "1234567890", offset: 0 },
    { keys: "qwertyuiop", offset: 0.3 },
    { keys: "asdfghjkl", offset: 0.8 },
    { keys: "zxcvbnm", offset: 1.3 },
    { keys: ",./", offset: 1.8 }
  ];
  var neighborMap = buildNeighborMap();
  var activeRun = null;
  var currentStatus = {
    running: false,
    detail: "Idle. Click where you want the text to start, then press Start."
  };
  var DIAGNOSTIC_METHODS = [
    {
      label: "AAA",
      description: "Paste event on iframe contenteditable",
      run: () => dispatchDocsPaste(getDocsContentEditableTarget(), "AAA ")
    },
    {
      label: "BBB",
      description: "Paste event on iframe activeElement",
      run: () => dispatchDocsPaste(getDocsActiveElementTarget(), "BBB ")
    },
    {
      label: "CCC",
      description: "Bubbling paste event on iframe contenteditable",
      run: () => dispatchDocsPaste(getDocsContentEditableTarget(), "CCC ", { bubbles: true, cancelable: true })
    },
    {
      label: "DDD",
      description: "iframe execCommand insertText",
      run: () => {
        const doc = getDocsIframeDocument();
        return doc ? tryExecInsert(doc, "DDD ") : false;
      }
    },
    {
      label: "EEE",
      description: "window execCommand insertText",
      run: () => tryExecInsert(document, "EEE ")
    },
    {
      label: "FFF",
      description: "beforeinput/input insertText on iframe contenteditable",
      run: () => dispatchInsertEvents(getDocsContentEditableTarget(), "FFF ", "insertText")
    },
    {
      label: "GGG",
      description: "keydown/keypress/input/keyup on iframe contenteditable",
      run: () => dispatchKeyboardTyping(getDocsContentEditableTarget(), "GGG ")
    },
    {
      label: "HHH",
      description: "beforeinput/input insertFromPaste on iframe contenteditable",
      run: () => dispatchInsertEvents(getDocsContentEditableTarget(), "HHH ", "insertFromPaste")
    }
  ];
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    void handleMessage(message).then(sendResponse);
    return true;
  });
  async function handleMessage(message) {
    if (message.type === "GET_STATUS") {
      return { ok: true, status: currentStatus };
    }
    if (message.type === "STOP_DRIP") {
      stopRun("Stopped.");
      return { ok: true, status: currentStatus };
    }
    if (message.type === "RUN_DIAGNOSTICS") {
      stopRun("Restarting diagnostics...");
      const run2 = {
        cancelled: false,
        activeTypingMs: 0
      };
      activeRun = run2;
      setStatus(true, "Running typing diagnostics in 3...");
      void runTypingDiagnostics(run2);
      return { ok: true, status: currentStatus };
    }
    if (!message.payload.text.trim()) {
      setStatus(false, "Add some text in the popup first.");
      return { ok: false, status: currentStatus, error: currentStatus.detail };
    }
    stopRun("Restarting...");
    const run = {
      cancelled: false,
      activeTypingMs: 0
    };
    activeRun = run;
    setStatus(true, "Starting to type in 3...");
    void runDripwriter(run, normalizeSettings(message.payload));
    return { ok: true, status: currentStatus };
  }
  function setStatus(running, detail) {
    currentStatus = { running, detail };
  }
  function stopRun(detail) {
    if (activeRun) {
      activeRun.cancelled = true;
      activeRun = null;
    }
    setStatus(false, detail);
  }
  async function runDripwriter(run, settings) {
    try {
      await runCountdown(run);
      if (run.cancelled || activeRun !== run) {
        return;
      }
      setStatus(true, "Typing...");
      const text = settings.text.replace(/\r\n/g, "\n");
      for (let index = 0; index < text.length; index += 1) {
        if (run.cancelled || activeRun !== run) {
          return;
        }
        const char = text[index];
        if (shouldTakeBreak(run, settings, text, index)) {
          await takeBreak(run, settings);
        }
        await insertText(run, char);
        await wait(run, charDelay(char, settings), true);
        if (index > 0 && index % 30 === 0) {
          const progress = Math.round(index / text.length * 100);
          setStatus(true, `Typing... ${progress}%`);
        }
      }
      if (!run.cancelled && activeRun === run) {
        activeRun = null;
        setStatus(false, "Finished typing.");
      }
    } catch (error) {
      if (activeRun === run) {
        activeRun = null;
      }
      const detail = error instanceof Error ? error.message : "Typing failed.";
      setStatus(false, detail);
    }
  }
  async function runTypingDiagnostics(run) {
    try {
      await runCountdownWithPrefix(run, "Running typing diagnostics");
      for (const method of DIAGNOSTIC_METHODS) {
        if (run.cancelled || activeRun !== run) {
          return;
        }
        setStatus(true, `Testing ${method.label}: ${method.description}`);
        try {
          method.run();
        } catch {
        }
        await wait(run, 900, false);
      }
      if (!run.cancelled && activeRun === run) {
        activeRun = null;
        setStatus(false, "Diagnostics finished. Check which markers appeared in the doc.");
      }
    } catch (error) {
      if (activeRun === run) {
        activeRun = null;
      }
      const detail = error instanceof Error ? error.message : "Diagnostics failed.";
      setStatus(false, detail);
    }
  }
  function normalizeSettings(settings) {
    const merged = { ...DEFAULT_SETTINGS, ...settings };
    const breakMinSeconds = clamp(Math.round(merged.breakMinSeconds), 3, 60);
    const breakMaxSeconds = clamp(Math.round(merged.breakMaxSeconds), breakMinSeconds, 90);
    return {
      text: merged.text,
      wpm: clamp(Math.round(merged.wpm), 20, 150),
      typoRate: clamp(Math.round(merged.typoRate), 0, 30),
      detourRate: clamp(Math.round(merged.detourRate), 0, 25),
      breakFrequencySeconds: clamp(Math.round(merged.breakFrequencySeconds), 10, 600),
      breakMinSeconds,
      breakMaxSeconds
    };
  }
  function buildNeighborMap() {
    const positions = /* @__PURE__ */ new Map();
    keyboardRows.forEach((row, rowIndex) => {
      [...row.keys].forEach((key, columnIndex) => {
        positions.set(key, { row: rowIndex, column: row.offset + columnIndex });
      });
    });
    const map = /* @__PURE__ */ new Map();
    positions.forEach((position, key) => {
      const neighbors = [];
      positions.forEach((otherPosition, otherKey) => {
        if (key === otherKey) {
          return;
        }
        const rowDistance = Math.abs(position.row - otherPosition.row);
        const columnDistance = Math.abs(position.column - otherPosition.column);
        if (rowDistance <= 1 && columnDistance <= 1.2) {
          neighbors.push(otherKey);
        }
      });
      map.set(key, neighbors);
    });
    return map;
  }
  function shouldTakeBreak(run, settings, text, index) {
    if (run.activeTypingMs < settings.breakFrequencySeconds * 1e3) {
      return false;
    }
    const previousChar = text[index - 1] ?? "";
    return /\s|[.,!?;:]/.test(previousChar);
  }
  async function takeBreak(run, settings) {
    const durationSeconds = randomBetween(settings.breakMinSeconds, settings.breakMaxSeconds);
    run.activeTypingMs = 0;
    setStatus(true, `Taking a ${durationSeconds.toFixed(1)}s break...`);
    await wait(run, durationSeconds * 1e3, false);
    setStatus(true, "Typing...");
  }
  async function insertText(run, text) {
    const target = await ensureEditorTarget(run);
    if (!target) {
      throw new Error("The Google Docs cursor was lost. Click back into the document and retry.");
    }
    if (tryExecInsert(target.doc, text)) {
      return;
    }
    throw new Error("Unable to insert text into Google Docs.");
  }
  async function ensureEditorTarget(run) {
    const target = findDocsTarget();
    if (target) {
      target.element.focus({ preventScroll: true });
      return target;
    }
    return null;
  }
  async function runCountdown(run) {
    await runCountdownWithPrefix(run, "Starting to type");
  }
  async function runCountdownWithPrefix(run, prefix) {
    for (const step of [3, 2, 1]) {
      if (run.cancelled || activeRun !== run) {
        return;
      }
      setStatus(true, `${prefix} in ${step}...`);
      await wait(run, 1e3, false);
    }
  }
  function findDocsTarget() {
    const doc = getDocsIframeDocument();
    const element = getDocsContentEditableTarget();
    if (doc && element) {
      return { doc, element };
    }
    return null;
  }
  function tryExecInsert(doc, text) {
    try {
      return doc.execCommand("insertText", false, text);
    } catch {
      return false;
    }
  }
  function getDocsIframeDocument() {
    const iframe = document.querySelector("iframe.docs-texteventtarget-iframe");
    return iframe?.contentDocument ?? null;
  }
  function getDocsContentEditableTarget() {
    return getDocsIframeDocument()?.querySelector("[contenteditable=true]") ?? null;
  }
  function getDocsActiveElementTarget() {
    const activeElement = getDocsIframeDocument()?.activeElement;
    return activeElement instanceof HTMLElement ? activeElement : null;
  }
  function dispatchDocsPaste(element, text, options = {}) {
    try {
      if (!element) {
        return false;
      }
      const data = new DataTransfer();
      data.setData("text/plain", text);
      const pasteEvent = new ClipboardEvent("paste", { ...options, clipboardData: data });
      pasteEvent.clipboardData?.setData("text/plain", text);
      element.dispatchEvent(pasteEvent);
      return true;
    } catch {
      return false;
    }
  }
  function dispatchInsertEvents(element, text, inputType) {
    if (!element) {
      return false;
    }
    try {
      element.focus({ preventScroll: true });
      element.dispatchEvent(
        new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          data: text,
          inputType
        })
      );
      element.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          data: text,
          inputType
        })
      );
      return true;
    } catch {
      return false;
    }
  }
  function dispatchKeyboardTyping(element, text) {
    if (!element) {
      return false;
    }
    try {
      element.focus({ preventScroll: true });
      for (const char of text) {
        const code = /^[A-Z]$/.test(char) ? `Key${char}` : char === " " ? "Space" : "";
        element.dispatchEvent(new KeyboardEvent("keydown", { key: char, code, bubbles: true }));
        element.dispatchEvent(new KeyboardEvent("keypress", { key: char, code, bubbles: true }));
        element.dispatchEvent(
          new InputEvent("beforeinput", {
            bubbles: true,
            cancelable: true,
            data: char,
            inputType: "insertText"
          })
        );
        element.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            data: char,
            inputType: "insertText"
          })
        );
        element.dispatchEvent(new KeyboardEvent("keyup", { key: char, code, bubbles: true }));
      }
      return true;
    } catch {
      return false;
    }
  }
  function charDelay(char, settings) {
    const baseDelay = 6e4 / (settings.wpm * 5);
    let delay = baseDelay * randomBetween(0.72, 1.32);
    if (char === " ") {
      delay *= 0.55;
    } else if (char === "\n") {
      delay *= 3.8;
    } else if (/[.,!?;:]/.test(char)) {
      delay *= 2.7;
    } else if (/[A-Z]/.test(char)) {
      delay *= 1.15;
    }
    return delay;
  }
  async function wait(run, ms, countsTowardTyping) {
    if (countsTowardTyping) {
      run.activeTypingMs += ms;
    }
    if (run.cancelled || activeRun !== run) {
      return;
    }
    await new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }
  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }
})();
//# sourceMappingURL=content.js.map
