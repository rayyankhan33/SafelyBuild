# Running SafelyBuild with Docker

The stack has four containers:

| Container | Image | What it does | Reachable at |
|---|---|---|---|
| `db` | `postgres:18` | Database (volume `pgdata`) | inside the network only |
| `inference` | built from `services/inference/Dockerfile` | Image analysis (FastAPI), with the committed model files | inside the network only |
| `api` | built from `apps/api/Dockerfile` | REST API; applies migrations on start; frames in volume `frames` | `127.0.0.1:4000` (local checks) |
| `web` | built from `apps/web/Dockerfile` | Built web app on nginx; forwards `/api` to `api` | `http://localhost:8080` |

Each container has a health check, and they start in order: `db` and `inference`, then `api`, then `web`.

## Start

```sh
cp .env.docker.example .env.docker     # set JWT_SECRET to a long random string
docker compose --env-file .env.docker up -d --build
docker compose --env-file .env.docker ps   # all four should say "healthy"
```

Open <http://localhost:8080>.

## Demo data

The demo project uses synthetic camera frames sent through the real ingest, analysis and roll-up pipeline (see `apps/api/src/db/seed.js`). Build it once, with the stack running:

```sh
docker compose --env-file .env.docker --profile demo run --rm seed
docker compose --env-file .env.docker --profile demo stop inference-demo
```

The seed talks to a separate `inference-demo` container that has synthetic frames switched on (`ENABLE_DEMO_FRAMES=1`). The main `inference` container never has them on, so a real site cannot be sent synthetic frames by mistake. The seed does nothing if the demo organisation already exists. The demo logins are listed in `docs/demo-accounts.md`.

## Everyday commands

| Task | Command |
|---|---|
| Logs | `docker compose --env-file .env.docker logs -f api` |
| Stop (keep data) | `docker compose --env-file .env.docker down` |
| Stop and delete all data | `docker compose --env-file .env.docker down -v` |
| Rebuild after a code change | `docker compose --env-file .env.docker up -d --build` |
| Database shell | `docker compose --env-file .env.docker exec db psql -U postgres safelybuild` |
| API health | `curl http://127.0.0.1:4000/api/health` |

## Configuration

All settings are in `.env.docker` (git-ignored); `.env.docker.example` lists them. `JWT_SECRET` is required, and the API refuses to start without it in production mode. The optional AI assistant needs `AGENT_ENABLED=1` and `GEMINI_API_KEYS`. When it is on, project figures are sent to Google (see `docs/assistant.md`).

## Before a real deployment

- Serve over HTTPS: put a reverse proxy with a certificate in front of `web`, or terminate TLS on the host.
- Change `POSTGRES_PASSWORD` and keep `.env.docker` out of version control.
- Back up the `pgdata` and `frames` volumes.
- Set a retention policy for frames and give workers notice before cameras go live (risk R9).
- The YOLO-World zero-shot backend is not in the image, because it needs PyTorch and about 380 MB of weights. The trained models it does contain are the crack CNN, the concrete-scene gate, the element model and the schedule forecast model.
