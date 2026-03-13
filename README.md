# Dripwriter

Dripwriter is a TypeScript Chrome/Firefox extension that types pasted text into Google Docs with:

- adjustable typing speed
- keyboard-neighbor typos that get corrected
- occasional false-start words pulled from nearby context and fully deleted
- configurable short breaks

## Development

```bash
npm install
npm run build
```

Load the generated `dist/` directory as an unpacked extension in Chrome or Firefox.

## Usage

1. Open a Google Docs document.
2. Click where the typing should begin.
3. Open the Dripwriter popup.
4. Paste text, set the typing cadence, and press Start.
5. Reopen the popup and press Stop at any time.
