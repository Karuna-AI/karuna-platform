# Contributing to Karuna

Thanks for your interest in Karuna — a voice-first AI companion for elderly users.

## Before you start

- Karuna is a proprietary product in active development and private testing. This
  repository is public for transparency; it is not open source, and contributions
  are accepted at the maintainers' discretion.
- Please open an issue before large changes so we can discuss fit, especially for
  anything touching OTP handling, the Vault, health data, or scam detection —
  safety for elderly users comes first.

## Good first contributions

- Accessibility improvements (large text, contrast, screen-reader labels, voice flows)
- Indic-language copy and voice-prompt improvements
- Documentation fixes and clearer setup instructions
- Bug reports with device, OS version, language, and steps to reproduce

## Development

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system design, setup, and
environment variables. Never commit real credentials, `.env` files, or user data.

## Code style

- TypeScript strict mode, ESLint, Prettier
- Conventional commit messages
- Tests for behaviour changes where practical

## Maintainers

- Vipul Karanjkar ([@idvipul](https://github.com/idvipul)) — main developer
- Snehal Karanjkar — founder / product
