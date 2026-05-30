# AI Agent Workbench

AI Agent Workbench is a local desktop AI assistant built with Electron, React, Vite, and Express. It supports multiple LLM providers, local file operations, shell execution, markdown rendering, workspace previews, automations, and configurable model routing.

## Features

- Multi-provider model configuration for OpenAI-compatible APIs, Anthropic, Google Gemini, DeepSeek, Qwen, Zhipu, Moonshot, and custom endpoints
- Local backend proxy for API requests and tool execution
- Chat workspace with project organization, previews, token statistics, and export tools
- Electron desktop shell with a bundled Express backend
- Optional automation and local memory utilities stored outside the repository

## Security Notes

- No API keys are committed to this repository.
- Runtime data, local memory, packaged builds, dependency folders, logs, and environment files are ignored by Git.
- LLM API keys are entered by the user at runtime. General provider keys are obfuscated before local browser persistence; vision API keys are kept in memory and are not persisted by the frontend store.
- The backend restricts local file access to configured roots. Use `T_CODE_ROOTS` and `T_CODE_OPEN_SOURCE_ROOT` to narrow access in production.

## Requirements

- Node.js 20 or newer
- npm

## Development

```bash
npm install
npm run dev
```

The development command starts:

- backend: `http://localhost:3001`
- frontend: `http://localhost:3000`

## Build

```bash
npm run build
npm run dist:win
```

`npm run build` creates the Vite web build. `npm run dist:win` packages the Windows desktop app with `electron-builder`.

## Useful Environment Variables

- `T_CODE_PORT`: backend port, default `3001`
- `T_CODE_ROOTS`: semicolon-separated allowed filesystem roots
- `T_CODE_OPEN_SOURCE_ROOT`: directory used by open-source project helper tools

## Repository Hygiene

The following are intentionally excluded from version control:

- `node_modules/`
- `dist/`
- `t-code-dist/`
- `.workbuddy/`
- `.codex/`
- `.automations.json`
- `.env*`
- key/certificate/database files
