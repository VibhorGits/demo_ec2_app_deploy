# Vault Server (self-hosted)

Standalone Node + Express backend for the Bookmark & Note Vault.
Storage is a flat `entries.json` file next to `server.js`.

## Run

```bash
cd server
npm install
npm start          # listens on http://localhost:3001
# or: PORT=4000 npm start
```

## Point the frontend at it

The frontend reads `VITE_API_URL` at build time, and also falls back to
whatever is saved in `localStorage.vaultApiUrl` (settable from the UI).

```bash
# in project root
echo 'VITE_API_URL=http://localhost:3001' > .env.local
```

## API

- `GET  /entries?search=kw` — list, newest first, pinned floated to top
- `POST /entries` — body `{ content, note?, tags? }` (auto URL vs text)
- `PATCH /entries/:id` — `{ isPinned?, isActioned?, note?, tags? }`
- `DELETE /entries/:id`

Data lives in `server/entries.json`. Back it up like any other file.
