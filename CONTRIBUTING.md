# Contributing to PrintPulse

Thank you for your interest in contributing! This document explains how to get started.

## Ways to contribute

- **Bug reports** — open an issue with steps to reproduce
- **Feature requests** — open an issue describing the use case
- **Code** — fork, branch, code, PR
- **Documentation** — fix typos, improve explanations
- **Testing** — test on different printer brands and report results

## Development setup

```bash
git clone https://github.com/nikasarkisov/printpulse.git
cd printpulse
cp .env.example .env
docker compose up -d
```

Backend hot-reloads automatically. Frontend hot-reloads via Next.js dev server.

## Branch naming

- `fix/short-description` — bug fixes
- `feat/short-description` — new features
- `docs/short-description` — documentation only

## Pull request checklist

- [ ] Branch is up to date with `main`
- [ ] Code follows the existing style (no unnecessary comments, no unused imports)
- [ ] Docker build passes (`docker compose build`)
- [ ] Tested manually in the browser
- [ ] PR description explains what changed and why

## Commit style

```
fix: printer card not showing offline duration
feat: add network scan pagination
docs: update SNMP v3 setup guide
```

## Reporting security vulnerabilities

Do **not** open a public issue for security bugs. Email `security@printpulse.io` instead.

## License

By contributing, you agree your contributions will be licensed under the MIT License.
