# Changemappers

![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)
![Node.js](https://img.shields.io/badge/Node.js-24-green)
![Next.js](https://img.shields.io/badge/Next.js-16-black)
![React](https://img.shields.io/badge/React-19.2.3-blue)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38b2ac)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)
![Prisma](https://img.shields.io/badge/Prisma-7-2d3748)

**Changemappers** is a modern, community-driven platform built to empower change. Leveraging the latest web technologies, it provides a robust interface for mapping, real-time collaboration, and community engagement.

## 🚀 Features

-   **Modern Tech Stack**: Built with Next.js 16 (App Router), React 19, and TailwindCSS v4.
-   **Interactive Maps**: Integrated high-performance mapping using Leaflet and React-Leaflet.
-   **Community interaction**: messaging, feeds and notifications.
-   **Internationalization (i18n)**: Full multi-language support (i18next).
-   **Robust Database**: PostgreSQL with Prisma 7 and the `pg` adapter for type-safe database interactions.

## 🛠️ Tech Stack

-   **Framework**: [Next.js 16](https://nextjs.org/)
-   **UI Library**: [React 19](https://react.dev/)
-   **Styling**: [TailwindCSS v4](https://tailwindcss.com/)
-   **Language**: [TypeScript](https://www.typescriptlang.org/)
-   **Database**: [PostgreSQL](https://www.postgresql.org/)
-   **ORM**: [Prisma](https://www.prisma.io/)
-   **Code Quality**: [ESLint](https://eslint.org/)
-   **Icons**: [Lucide React](https://lucide.dev/)

## 🏁 Run it in production (Docker Compose)

This repository holds what a production server needs to build, set up, run and back up the app. It has
no test suite, development tooling or monitoring setup.

### You need

-   Docker with the Compose plugin
-   A domain, a reverse proxy that terminates TLS, and an email provider

### First start

1.  **Create `.env`**
    ```bash
    cp .env.example .env
    ```
    Replace every `replace-with-…` value with a long random one (`openssl rand -base64 48`). Set
    `NODE_ENV=production`, your public URL, the email settings, and the `COMPOSE_DATABASE_URL`,
    `DB_PASSWORD`, `APP_DB_PASSWORD`, `BACKUP_DB_PASSWORD` and `SEED_CMAP_ADMIN_PASSWORD` values.
    Compose names any required value that is still missing.
    Set `SEED_CMAP_ADMIN_EMAIL` to a mailbox you control: it becomes your first administrator.
    For backups set `BACKUP_PUBLIC_KEY` to an [age](https://github.com/FiloSottile/age) public key
    (`age-keygen -o backup.key`; keep that file somewhere safe and off the server). Backups are always
    encrypted, so they fail until the key is set.
    For rate limiting set either the two `UPSTASH_REDIS_REST_*` values, or `RATE_LIMIT_PROVIDER=memory`
    for a single server; the app refuses to start without one of them.

2.  **Build and set up the database** (once, on an empty volume)
    ```bash
    docker compose build
    ```
    ```bash
    docker compose up -d --wait db
    ```
    ```bash
    docker compose --profile bootstrap run --rm db-bootstrap
    ```

3.  **Start**
    ```bash
    docker compose up -d
    ```
    The app listens on `127.0.0.1:3000`; `/api/health` reports its state. The `backup` service runs the
    database backups and the scheduled maintenance jobs.

### Upgrades

Back up first, build the new version, then apply migrations and restart:

```bash
docker compose --profile bootstrap run --rm --entrypoint node db-bootstrap /app/scripts/db/migration-preflight.mjs deploy
```

```bash
docker compose up -d
```

### Good to know

-   This setup runs the Next.js server only, so real-time socket chat is not available.
-   The foundation seed creates one administrator account for `SEED_CMAP_ADMIN_EMAIL`; left empty, it
    creates none, and running the bootstrap seed again after setting it adds the account. Change its
    password after your first sign-in.

## 🤝 Contributing

Each release replaces this repository with a fresh snapshot, so pull requests cannot be merged here.
Ideas, questions and security reports are very welcome at changemappers@pm.me.

## 📄 License

Changemappers is a dual-licensed, anti-extractive commons:

- **Code** is licensed under the **GNU Affero General Public License v3 (or later)** — see [`LICENSE`](./LICENSE) (`AGPL-3.0-or-later`).
- **Content / knowledge commons** (documentation, curated taxonomy and governance prose) is licensed under **Creative Commons Attribution-ShareAlike 4.0 International** — see [`LICENSE-CONTENT`](./LICENSE-CONTENT) (`CC-BY-SA-4.0`).

The full canonical license texts live in the `LICENSE` and `LICENSE-CONTENT` files at the repository root.
