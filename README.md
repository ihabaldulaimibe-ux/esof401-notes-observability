# Notes API: package, deploy and observe

ESOF401 Software Deployment and Maintenance, final assignment.
**Ihab Luay ALDULAIMI · 20222022817**

A small notes API, packaged with Docker. GitHub Actions builds, tests and publishes it, and Prometheus, Grafana and Loki watch it while it runs.

[![CI/CD](https://github.com/ihabaldulaimibe-ux/esof401-notes-observability/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/ihabaldulaimibe-ux/esof401-notes-observability/actions/workflows/ci-cd.yml)

![Architecture](docs/architecture.png)

## Chosen tools

| Phase | Tool | Configuration |
|---|---|---|
| Packaging | **Docker** (Engine + Compose) | [`Dockerfile`](Dockerfile), [`docker-compose.yml`](docker-compose.yml) |
| Deployment (CI/CD) | **GitHub Actions** | [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) |
| Monitoring | **Prometheus + Grafana** | [`monitoring/prometheus/`](monitoring/prometheus), [`monitoring/grafana/`](monitoring/grafana) |
| Logging (bonus) | **Grafana Loki** (logs shipped by Grafana Alloy) | [`monitoring/loki/loki-config.yml`](monitoring/loki/loki-config.yml), [`monitoring/alloy/config.alloy`](monitoring/alloy/config.alloy) |

## The application

Node.js 22 and Express. Notes are kept in memory, because the assignment is about deploying and observing the application, not about its storage.

| Method | Path | What it does |
|---|---|---|
| GET | `/notes?q=text` | List notes, optionally filtered by a search word |
| POST | `/notes` | Create a note `{ "title": "...", "content": "..." }`. Returns 400 if invalid |
| GET | `/notes/:id` | One note. Returns 404 if missing |
| DELETE | `/notes/:id` | Delete a note. Returns 204, or 404 if missing |
| GET | `/health` | `{ "status": "ok", ... }`, also used by Docker's `HEALTHCHECK` |
| GET | `/metrics` | Prometheus metrics: request counter, duration histogram, notes stored, process metrics |
| GET | `/debug/slow`, `/debug/fail` | Demo only: a slow request (0.5–2 s) and a server error (500). Disable with `ENABLE_DEBUG_ROUTES=false` |

Every request writes one JSON log line:
- 2xx responses are logged at `info`.
- 4xx responses are logged at `warn`.
- 5xx responses are logged at `error`, with the stack trace.

Each line carries `service` and `student` fields:

```json
{"level":"error","time":"2026-12-21T18:40:12.003Z","service":"notes-api","student":"Ihab Luay ALDULAIMI (20222022817)","method":"GET","route":"/debug/fail","status":500,"durationMs":2,"msg":"request failed"}
```

## Run everything

Requirements: Docker Desktop (or Docker Engine with Compose v2), about 2 GB of free RAM, and Node.js 22 to generate traffic.

```bash
git clone https://github.com/ihabaldulaimibe-ux/esof401-notes-observability.git
cd esof401-notes-observability
docker compose up -d --build
docker compose ps          # all 5 services "Up", notes-api "(healthy)"
```

| Service | URL |
|---|---|
| Notes API | http://localhost:8080/health |
| Grafana | http://localhost:3030 (the "Notes API" dashboard opens as the home page; admin login `admin` / `admin` unless set in `.env`) |
| Prometheus | http://localhost:9090/targets and http://localhost:9090/alerts |
| Loki | http://localhost:3100/ready (query it from Grafana → Explore → Loki) |

If a port is already in use, copy `.env.example` to `.env` and change `API_PORT`, `GRAFANA_PORT` or `PROMETHEUS_PORT`.

### Generate traffic

Run this for 2 minutes. It sends normal requests plus some 400/404 responses, slow requests and 500 errors:

```bash
node scripts/traffic.js 120 http://localhost:8080
```

Or try a few requests by hand:

```bash
curl -X POST localhost:8080/notes -H "Content-Type: application/json" -d '{"title":"First note","content":"hello"}'
curl localhost:8080/notes
curl localhost:8080/debug/fail        # creates an error log and counts towards the error-rate alert
```

### What to look at

- **Grafana → Notes API dashboard:**
  - Requests per second, error rate, p95 response time and notes stored.
  - Request rate by route, latency percentiles and errors by route.
  - Logs filtered with the **Log level** drop-down.
- **Grafana → Explore → Loki:** `{service="notes-api", level="error"}` shows only the error lines.
- **Prometheus → Alerts:**
  - `NotesApiHighErrorRate` fires when more than 5% of requests fail for 30 s. Try `for i in $(seq 50); do curl -s localhost:8080/debug/fail; done`.
  - `NotesApiSlowResponses` and `NotesApiDown` are also defined.

### Stop

```bash
docker compose down        # keep stored metrics and logs
docker compose down -v     # also delete the volumes
```

## Run without Docker (development)

```bash
npm install
npm test                   # 5 automated tests (Node's built-in test runner)
npm start                  # http://localhost:3000
```

## CI/CD pipeline

`.github/workflows/ci-cd.yml` runs on every push and pull request to `main`. It can also be started by hand from the Actions tab.

1. **Build:**
   - `npm ci`
   - syntax check
   - `docker compose config` to validate the compose file
2. **Test:** `npm test`
3. **Package:**
   - `docker build`
   - start the container and wait for `/health` to answer (smoke test)
   - push the image to GitHub Container Registry as `ghcr.io/ihabaldulaimibe-ux/esof401-notes-observability:latest` and `:<commit>`

Pull requests run all stages except the push.

Each stage only starts when the previous one passed. The registry login uses the temporary `GITHUB_TOKEN`, so no password is stored in the repository.

To run the published image without building it:

```bash
docker run -p 8080:3000 ghcr.io/ihabaldulaimibe-ux/esof401-notes-observability:latest
```

## Repository layout

```
src/                     application (app.js routes, logger.js, metrics.js, store.js, server.js)
test/                    automated tests
scripts/traffic.js       traffic generator
Dockerfile               two-stage image, non-root user, health check
docker-compose.yml       API + Prometheus + Grafana + Loki + Alloy
.github/workflows/       CI/CD pipeline
monitoring/prometheus/   scrape config and alert rules
monitoring/grafana/      provisioned data sources and the dashboard JSON
monitoring/loki/         Loki configuration
monitoring/alloy/        log collection from Docker to Loki
docs/                    architecture diagram
```

## Troubleshooting

| Problem | Fix |
|---|---|
| `port is already allocated` | Another program uses the port. Set another one in `.env` (see `.env.example`) |
| No logs in Loki | Check `docker compose logs alloy`. Alloy needs the Docker socket; on Windows and macOS, Docker Desktop provides `/var/run/docker.sock` |
| Dashboard panels empty | Wait 15–30 s after starting, then generate traffic. Check http://localhost:9090/targets shows `notes-api` as UP |
| Grafana asks for a login | Anonymous viewing is on. Log in as `admin` only to edit |
