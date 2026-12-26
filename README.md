<div align="center">

<img src="store-assets/app-icon-512.png" width="96" alt="Karuna app icon" />

# Karuna

### A voice-first AI companion that helps elderly parents use their phone — in their own language.

OTP reading · Scam protection · "Explain this to me" · Messages read aloud · Video-calling grandchildren

[Website](https://karunaapp.in) · [Join the waitlist](https://karunaapp.in)

[![Test](https://github.com/Karuna-AI/karuna-platform/actions/workflows/test.yml/badge.svg?branch=master)](https://github.com/Karuna-AI/karuna-platform/actions/workflows/test.yml)

<img src="store-assets/ios-screenshot-1-1284x2778.png" width="220" alt="Karuna home screen" />
<img src="store-assets/ios-screenshot-2-1284x2778.png" width="220" alt="Karuna voice conversation" />
<img src="store-assets/ios-screenshot-3-1284x2778.png" width="220" alt="Karuna care features" />

</div>

## Why Karuna exists

Millions of elderly parents in India and the diaspora are locked out of the digital world — not because they can't learn, but because phones were never designed for them. A mother calls her son every time an OTP arrives. A father can't find the video-call button to see his grandchildren. A forwarded message might be a scam, and there's no one to ask.

Karuna sits on a parent's phone and does what a good child would: answers in the language they're comfortable in, reads messages aloud, explains confusing screens in plain words, warns about likely scams, and helps family stay close through a Care Circle. Karuna is being built for Hindi, Hinglish, Marathi, Tamil, Telugu, Bengali, Kannada, Malayalam, Gujarati, Punjabi, and English.

One simple chat. One big voice button. No tabs to get lost in.

## What Karuna is being built to do

- **🎙️ Voice-first, in their language** — talk naturally; Karuna answers by voice and text
- **🔐 OTP reading** — help a parent find and use one-time codes without panic
- **🛡️ Scam protection** — check suspicious messages and explain the risk in plain words
- **💬 "Explain this to me"** — any confusing message, bill, or screen, explained simply
- **🔊 Messages read aloud** — for low vision and low literacy
- **👨‍👩‍👧 Care Circle** — family members coordinate reminders, check-ins, and video calls
- **❤️ Health & reminders** — medication and appointment reminders and health check-ins
- **🔒 Vault** — important documents and details, protected by Face ID / PIN

## How it works for a family

Aai takes Metformin at 8 AM. Her son adds it in the caregiver portal, and her phone starts reminding her at 8:00. If she marks it taken, that's it. If nothing is marked by 9:00, Karuna saves the dose as missed, and her son gets an alert in the portal and an email. Daily check-ins work the same way: if Aai doesn't answer, or says she's not feeling well, the family hears about it.

```mermaid
flowchart LR
  A[Caregiver adds a medicine<br/>in the portal] --> B[Parent's phone<br/>reminds at 8:00 AM]
  B -->|Marked taken| C[Saved as taken]
  B -->|Nothing by 9:00 AM| D[Server saves it as missed]
  D --> E[Caregiver gets a portal alert<br/>and an email]
```

## Built by

Karuna is built by a small family-led team:

- **Vipul Karanjkar** ([@idvipul](https://github.com/idvipul)) — **Main developer / Lead Data Engineer.** Vipul has built most of the Karuna platform and leads its development, bringing 7+ years of experience in data pipelines, microservices, CI/CD automation, and cloud infrastructure.
- **Snehal Karanjkar** — Founder; product, design, and elder-user research.

### Acknowledgements

Thanks to SreeGanesh Jagatab ([@sreejagatab](https://github.com/sreejagatab)), a former contractor who contributed to Karuna earlier in its development.

## Tech stack

- **Phone app:** React Native (Expo) · TypeScript · OpenAI (chat, Whisper STT) · HealthKit / Health Connect · EAS builds
- **Server:** Node.js / Express · PostgreSQL · WebSocket sync · Resend email · Railway
- **Portals:** React + Vite (caregiver and admin) · Vercel

Full system design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## What's in this repo

| Folder | What it is |
|---|---|
| `src/` | The parent's phone app (Expo / React Native) |
| `server/` | API server, database migrations and background checks (Node.js, PostgreSQL) |
| `caregiver-portal/` | Web portal where family members manage medicines and see alerts |
| `admin-portal/` | Internal admin portal |
| `__tests__/` | App and server tests, including real-database tests |
| `docs/` | Architecture, deployment runbook and design notes |

## Status

Karuna is in active development and private testing on iOS and Android. Medicine reminders, missed-dose alerts and daily check-in alerts for caregivers work end to end today. Join the waitlist at [karunaapp.in](https://karunaapp.in).

Developers: start with [CONTRIBUTING.md](CONTRIBUTING.md), then [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for setup and [docs/DEPLOYMENT_RUNBOOK.md](docs/DEPLOYMENT_RUNBOOK.md) for deploys.

## Contributing

Issues and ideas are welcome — especially from people building for elderly users, accessibility, and Indic-language voice interfaces. Please open an issue before large changes. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Proprietary — all rights reserved. This repository is public for transparency and collaboration with invited contributors; it is not open source.

---

*Built with love for elderly users and their caregivers. If Karuna's mission resonates, a ⭐ helps other families and builders find it.*
