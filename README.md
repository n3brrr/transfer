<div align="center">

<img src="client/public/favicon.svg" alt="Transferir" width="72" height="72" />

# Transferir

**Move files and text between your devices without uploading them anywhere.**

A personal web app that sends files and text between two devices paired with a code. Data travels directly between them over WebRTC; the server only helps them find each other and stores nothing.

![Node](https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38B2AC?logo=tailwindcss&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-DataChannel-333333)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

[Español](README.es.md) · [Run it at home](docs/arranque.md) · [Security](docs/seguridad.md) · [Test strategy](docs/estrategia-tests.md)

<img src="docs/capturas/principal.png" alt="Files screen of Transferir" width="320" />

</div>

---

## Table of contents

- [Description](#description)
- [Features](#features)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Quality and tests](#quality-and-tests)
- [Security](#security)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## Description

You create a room on one device, type its code on the other, and both can send files and text in either direction. There are no accounts, no database and no cloud storage: content goes from browser to browser, encrypted by WebRTC (DTLS), and everything is forgotten when the room closes. The other device needs nothing but a browser. Both devices must be on the same local network, because there is no TURN server to relay traffic between networks. The interface and the documentation under `docs/` are in Spanish.

## Features

| Area             | What it offers                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Rooms**        | An 8-character code (`XXXX-XXXX`) that expires after 5 minutes if nobody joins. Two devices at most.                      |
| **Pairing**      | Join by code, link or QR. Whoever created the room must accept the other device.                                          |
| **Files**        | Sent in 64 KB chunks with flow control, image thumbnails, speed and time left. Download everything into one folder.       |
| **Text**         | Up to 1 MB per text, with syntax highlighting when the content is code.                                                   |
| **Reconnection** | If a device drops out, the room waits 2 minutes and interrupted downloads continue where they stopped.                    |
| **Fallback**     | Browsers without a save dialog keep the file in memory first; large files show a warning and very large ones are refused. |
| **Notices**      | Asks before leaving with transfers in progress, and counts new items in the tab title while it is hidden.                 |
| **Device name**  | Each device can have an editable name that the other one sees.                                                            |

## Architecture

```mermaid
flowchart LR
  subgraph A["Device A · browser"]
    UA[React UI] --> SA[Room and channel]
  end
  subgraph B["Device B · browser"]
    UB[React UI] --> SB[Room and channel]
  end
  SA -->|"WebSocket /ws<br/>signaling only"| SRV[(Node server<br/>rooms in memory)]
  SB -->|"WebSocket /ws<br/>signaling only"| SRV
  SA <==>|"RTCDataChannel<br/>files and text"| SB
```

- **The server never sees content.** It only relays the WebRTC handshake (SDP and ICE candidates) between the two devices of a room.
- **One contract.** Every message, client to server and device to device, is typed in `shared/`, so both ends change together.
- **The other device is untrusted.** Types, sizes, ids and file names are validated on arrival, because anyone could speak the protocol.
- **Features do not import each other freely.** `pnpm lint` checks the allowed dependencies, listed in [`docs/feature-map.md`](docs/feature-map.md).

## Getting started

Requirements: [Node.js](https://nodejs.org/) 24 or later and [pnpm](https://pnpm.io/) 12. No keys or environment variables are needed for development.

```bash
git clone https://github.com/n3brrr/transfer.git
cd transfer
pnpm install
```

Start the server and the client in two terminals:

```bash
pnpm dev:server   # http://localhost:8080
pnpm dev:client   # http://localhost:5173, forwards /ws to the server
```

To try a transfer, open two browser windows, one of them private: create the room in one and join from the other.

## Scripts

| Command              | Description                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `pnpm dev:server`    | Development server with automatic reload, port 8080.                                          |
| `pnpm dev:client`    | Vite development server, with `/ws` forwarded to the server.                                  |
| `pnpm build`         | Builds the web app into `client/dist`.                                                        |
| `pnpm build:server`  | Builds the server into `dist-server/` (used by Docker).                                       |
| `pnpm start`         | Runs the server, which serves `client/dist`. Run `pnpm build` first.                          |
| `pnpm test`          | Unit and server tests with Vitest.                                                            |
| `pnpm test:e2e`      | Two real browsers connected over WebRTC. First time: `pnpm exec playwright install chromium`. |
| `pnpm test:coverage` | Tests plus coverage, with minimums for the delicate modules only.                             |
| `pnpm format`        | Formats everything with Prettier.                                                             |
| `pnpm format:check`  | Checks the format without changing files.                                                     |
| `pnpm lint`          | Prettier, ESLint and the architecture rules.                                                  |
| `pnpm typecheck`     | Type-checks the whole project.                                                                |
| `pnpm verify`        | Types, lint, tests with coverage and both builds. Run it before every commit.                 |

## Quality and tests

Tests go where a failure would do harm without anyone noticing: rooms and expiry, attempt limits, validation of what the other device sends, chunking and flow control. The interface and WebRTC are covered by end-to-end flows with two browsers, not by mocks. [`docs/estrategia-tests.md`](docs/estrategia-tests.md) explains what is tested, what is not, and why.

## Security

- **Pairing:** a code is not enough. The creator accepts or rejects each device within 60 seconds.
- **Limits:** failed attempts and room creation are limited per IP address and minute.
- **Browser:** a Content Security Policy, and the WebSocket only accepts the configured origin.
- **Containers:** unprivileged user, no Linux capabilities, read-only file system, memory and process limits.
- **Known risks:** documented and accepted in [`docs/seguridad.md`](docs/seguridad.md).

## Deployment

It runs on a home PC with Docker, in one of two ways. [`docs/arranque.md`](docs/arranque.md) has the step-by-step guide.

**On demand, local network only, no HTTPS.** No domain or `.env` needed:

```bash
docker compose -f docker-compose.local.yml up --build   # http://YOUR-PC-IP:8080
```

Without HTTPS, other devices lose the Paste button and the keep-screen-on feature, and received files go through memory first (1.5 GB per file at most). Everything else works the same.

**With a domain and HTTPS**, behind Caddy and [DuckDNS](https://www.duckdns.org/). Copy `.env.example` to `.env`, fill in `DOMAIN`, `DUCKDNS_TOKEN` and `BIND_IP`, then:

```bash
docker compose up -d --build   # https://YOUR_DOMAIN
```

> ⚠️ The app is meant for a home network only. Do not forward router ports or enable DMZ or UPnP towards this PC.

## Project structure

```text
transferir/
├── client/src/
│   ├── app/           # Startup, screen navigation and header
│   ├── sala/          # Pairing, signaling, WebRTC, room state, downloads and uploads
│   ├── archivos/      # Files screen
│   ├── texto/         # Text screen
│   ├── transferencia/ # Shared engine: chunking, flow control, validation, thumbnails
│   └── portapapeles/  # Clipboard
├── server/            # index.ts (HTTP and WebSocket) and sala/ (rooms and attempt limits)
├── shared/            # Protocol and token, used by client and server
├── tests/             # Vitest tests, and e2e/ with Playwright
├── docker/            # Dockerfiles and Caddyfile
└── docs/              # Guides, architecture and plan
```

## Documentation

All in Spanish:

- [`docs/arranque.md`](docs/arranque.md): install and run it at home.
- [`docs/architecture.md`](docs/architecture.md): decisions and the reasons behind them.
- [`docs/estrategia-tests.md`](docs/estrategia-tests.md): what is tested, what is not, and why.
- [`docs/seguridad.md`](docs/seguridad.md): security analysis and accepted risks.
- [`docs/feature-map.md`](docs/feature-map.md): features, folders and allowed dependencies.

## Contributing

1. Branch from `main` and open a pull request to it. `main` only receives reviewed pull requests.
2. Keep the change to one purpose, and add a test if it fixes a bug.
3. Run `pnpm verify`, and `pnpm test:e2e` if it touches the interface or the connection.
4. Use [Conventional Commits](https://www.conventionalcommits.org/), written in Spanish.

## License

[MIT](LICENSE) © [n3brrr](https://github.com/n3brrr)
