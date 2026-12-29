# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

### Confluence report

The `/report` page reads daily reports from the `AI` space by `YYYY-MM-DD`
title, and can aggregate the current week's Sunday-to-Friday reports or the
current month's reports from day one through today. It uses anonymous access
by default. Configure the Confluence base URL in the server environment:

- `CONFLUENCE_BASE_URL`: Confluence base URL.

For example, `CONFLUENCE_BASE_URL=http://192.168.80.65:8090`. The Confluence
instance must allow anonymous access to the page and its REST API. If
authentication is required, set `CONFLUENCE_AUTH=pat` with `CONFLUENCE_PAT`,
or set `CONFLUENCE_AUTH=basic` with `CONFLUENCE_USERNAME` and
`CONFLUENCE_PASSWORD`. Keep credentials on the server; do not expose them as
public runtime config.

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.
