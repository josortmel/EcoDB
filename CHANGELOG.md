# Changelog

All notable changes to EcoDB are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

**Version numbering (from 1.4.0).** EcoDB has one version: `api/version.py`, the same as the `ecodb-api` image tag, what `/health` reports and the release tag. It follows the public `v1.x` releases. Up to 1.3.2 the `ecodb-api` image carried its own internal tag (`0.2x`; production ran `0.25.0`), separate from the releases; from 1.4.0 they are one number. Raise the version with `scripts/subir_version.py`; when a `## [X.Y.Z]` section reaches `main`, CI publishes the release.

## [1.4.1] — 2026-12-01

### Security
- **Pillow 13 in the api, cell and worker** (it was 12.3 there; the embeddings service already had it). docling moves from 2.120.3 to 2.142.1, the first release that allows Pillow 13, with docling-core 2.108.0, doclang 0.10.1, docling-parse 7.28.0 and docling-ibm-models 4.0.5 pinned. With Pillow 13 the TIFF advisories (GHSA-wqgw-9xfh-qf2g, GHSA-xcvg-w56q-r89m) are fixed upstream, so the start-up guard no longer removes TIFF; FlashPix stays removed.

### Changed
- **docling 2.142.1 and HTML**: bold text in an HTML document comes out glued to the next word in the markdown (`el**domingo**`). Search is unaffected (the text index splits it). No HTML document is stored today; Markdown and plain text never go through docling, and the 31 docx and the PDF read the same or better (measured on all stored documents, old image against new).

### Maintenance
- Dead code found by `vulture` at 60 % removed, and the CI now blocks at 60 % with a reviewed allow-list.
- Runbook: `TELEGRAM_BOT_TOKEN` added to «What to keep», with a test that ties the table to `restore.sh`.

## [1.4.0] — 2026-11-24

Everything on `main` since 1.3.2 (July to November 2026), grouped by area.

### Release process
- **One version** in `api/version.py`, read by settings and `/health`; `test_version.py` fails if the three `ecodb-api` image tags in `docker-compose.yml` disagree. `scripts/subir_version.py X.Y.Z` raises it everywhere (now keeps LF line endings and prints on a Windows console).
- **CI on every PR and push to `main`**: the API test suite on a fresh database, one process per test file; `ruff format --check`, `ruff check`, `vulture` (blocking at 80 % confidence), `gitleaks`; and a `release` job that publishes `vX.Y.Z` from its CHANGELOG section.

### Security
- **Read-only API keys** (`api_keys.read_only`, migration 5.6.0): they only reach an explicit list of read routes, matched on the real path; `/events/broadcast` respects them too.
- **Pillow**: FlashPix decoding is removed when every container starts (GHSA-5x8w-8jj5-q52h); while the api is on Pillow < 13 (docling pins it), TIFF is removed as well (GHSA-wqgw-9xfh-qf2g, GHSA-xcvg-w56q-r89m). The embeddings service moves to Pillow 13.0.0.
- API, MCP and NER ports bound to loopback only. Dependency security bumps (fastapi, starlette, PyJWT, multipart, mcp and the patch releases of the scan).
- No private data or default passwords in the repository.

### Search and memory
- **Current decisions** (`decisiones_vigentes`): its own candidate path (vector + text by RRF, no graph), a per-half threshold and per-row scores; a superseding decision found before the one it replaces keeps the chain.
- **Graph expansion off by default** (`EXPAND_GRAPH=0`, `EXPAND_GRAPH_HOP2=0`), as a switch with the measurement next to it, not a removal.
- Reranker modes `replace | blend | off` (default `blend`, alpha 0.7); results carry `reranker_score`; the final order is always the composite score.
- Dormancy: a tag or date filter warns how many dormant matches it hid; returned memories wake up; access is recorded in the API process.
- Entity dictionary and node search match without accents; `search_nodes` returns active nodes only; `save_memory` honours stop entities.
- A `save_memory` during an outage is queued by the MCP with its final id and time, and re-sending it is a no-op; a re-send of a deleted memory is a 409, not a resurrection.

### Memory engine (cell)
- Every memory of a week lands in exactly one weekly cluster; a week can be rebuilt; a busy week is no longer split when the answer is cut; a rollup without narrative is retried, never stored empty.
- Monthly clusters take whole weeks and each level waits for its last source; the period's decisions feed the compression; consolidations do not reveal which model wrote them unless asked.
- Owners can re-narrate monthly and quarterly clusters (up to 32 000 characters).

### Graph
- AGE is the canonical projection of the SQL triples; AGE sync triggers pass values as `agtype` parameters; the predicate the agent asked for is stored and reported.
- **Migration 5.7.0**: a fresh install creates the predicate vocabulary tables (`predicates_canonical`, `predicate_aliases`, `pending_predicates`), which only existed in the original database.

### Operations
- Migrations run once per version of their file.
- `ecodb-api` dependencies pinned to production with `api/constraints.txt` and the base image pinned by digest; `ecodb-embeddings` gets the same (`embeddings/constraints.txt`, image `0.2.6`).
- Tests refuse to run against the live database and pass on a freshly created one, each file on its own.

## [1.3.2] — 2026-07-01

### Changed — NER image optimization

- **CPU-only torch pin on NER service**: `ner/Dockerfile` now installs `torch==2.12.1+cpu` via `--extra-index-url https://download.pytorch.org/whl/cpu`. Eliminates the full CUDA stack (~5.3GB of nvidia-cublas, nvidia-cuda-runtime, triton, etc.) that was pulled as a transitive dependency of GLiNER despite the NER service running CPU-only inference.
- **Image size**: `ecodb-ner` 8.36 GB → 1.77 GB (**−79%**, −6.59 GB).
- **Zero functional impact**: GLiNER entity extraction verified end-to-end (save_memory + entity extraction + semantic search + graph traversal). Full regression: 7/7 containers healthy, 5 MCP tools verified, 0 regressions.
- Revert anchor: `sha256:7504899c22d3ecad6ab281ab1e7350cd0862ce1bb6c252bee0dd9c830702a868` (pre-pin image).

## [1.3.1] — 2026-06-12

### Added — Progressive zoom & fractal navigation

v1.3 made the fractal memory reachable; v1.3.1 makes it **economical**. The telescopic view loaded everything (one agent booted 157 weekly + 2 monthly + 1 quarterly clusters); now each temporal layer is the compression of the previous one and closed periods are never re-read at finer granularity.

- **`GET /api/v1/clusters/telescopic/progressive`** — progressive-zoom boot view:
  - yearly: all active yearly clusters (previous years)
  - quarterly: only those not period-covered by an active yearly
  - monthly: only those not covered by an active quarterly/yearly
  - weekly: only the loose weeks of the open period
  - `recent_days`: raw memories not yet woven into any active weekly cluster (membership is the authoritative signal — period bounds lie when a partial week gets consolidated), capped at `max_recent_days` (default 14)
  - Per-level safety caps count **distinct periods**, not clusters (weekly clusters are thematic — one week can hold 10+ — so a cluster-count cap would silently drop whole weeks).
  - Same response shape as `/clusters/telescopic`: boot consumers can switch endpoints without changes. Real-data effect: that same agent now boots 1 quarterly + the open month's weeklies + unwoven raw memories.
- **`POST /api/v1/clusters/zoom`** — fractal drill-down over the cluster hierarchy. Without `cluster_id`, entry at the highest abstraction available (yearly → quarterly → monthly → weekly), or an explicit `level`. With `cluster_id`, returns that cluster's children — source clusters for higher levels, member memories for weekly. Optional `query_text` ranks children semantically (cosine over centroids / memory embeddings) **within the scope**; without it, chronological. Each child carries its id, so the caller keeps zooming until raw memories. Ownership-scoped end to end (agent resolution, cross-agent 404, member visibility checks).
- **2 new MCP tools** (38 → 40): `get_progressive_view`, `fractal_search`. Both declare `anthropic/maxResultSizeChars` (400K/200K) so a full boot arrives in ONE call without client-side `MAX_MCP_OUTPUT_TOKENS` configuration; `sections` parameter available for size-capped clients.
- **Week rollups** — the weekly layer now has a unified artifact. The consolidation cell weaves each closed week's thematic clusters into ONE weekly narrative (400-600 words, editable `CellAgent Week Rollup` template), with the thematic clusters preserved beneath it as `source_ids`. Views read by lineage: the boot shows one narrative per closed week; `fractal_search` zooms rollup → thematic clusters → raw memories. Monthly consolidation consumes rollups (lineage filter prevents eating the same week twice; weeks without a rollup fall back to their thematic clusters). Backfill is automatic: re-triggering an already-consolidated week creates the missing rollup, and the rollup's failure never sinks a successful thematic consolidation.
- **`recent_days` = the open edge only**: a memory is excluded if its date falls inside ANY active weekly period (closed weeks are never re-read, unclustered outliers included) or if it is woven into a weekly cluster.

### Changed — higher-consolidation prompts v2 (length calibration)

Real-data calibration: a quarterly generated against a 2500-4000-word target came out at 1250 words. Three compounding causes, all fixed:

- **Reading protocol**: each prompt now mandates a full pass over every source narrative before writing — every source week/month/quarter must be represented or the result is invalid. Forces real grounding instead of skimming.
- **Per-section word budgets** replacing the single global target (which reasoning models consistently undershoot by 10-60% in JSON output). Budgets sum above the floor to absorb the model's natural undershoot.
- **Hard absolute minimums** framed as execution failure (monthly ≥1600, quarterly ≥2800 aiming 3200-3800, yearly ≥4500 aiming 5000-6000), with explicit instruction to return to the sources for more material rather than pad.
- Measured effect (same agent, same sources): monthly 1413/1200/1510 → 1656/1949/1582 words; quarterly 1250 → 3189.
- `CELL_LLM_MAX_TOKENS` env (default 32768) replaces the hardcoded 16384 — yearly narratives plus reasoning tokens left no headroom.

### Fixed

- **Scheduled foresight extraction always failed when signals were found**: the metadata write cast confidence with `$4::text`, but asyncpg requires a Python `str` for text params and the cell passes a float → `DataError: invalid input for query argument $4`. Now `$4::float8`, consistent with existing metadata (confidence stored as JSON number). Verified against the live `ecodb_cell` role with the exact crashing value.
- **Deleted clusters silently blocked regeneration**: `_check_idempotency` only looked at `cell_runs`, so a completed run whose cluster had since been deleted still blocked the period forever. This is how an agent's quarterly got built from 2 months instead of 3 — the missing month's regeneration was skipped without a trace. For higher consolidation, idempotency now also requires the active cluster to exist.
- **Overlapping weekly clusters**: the manual-trigger default period was a rolling `(today-6, today)` window anchored to the invocation day, while cron used calendar weeks — three different paths cut weeks three different ways, producing overlapping weekly clusters with memories counted twice. `_default_period` now anchors to the last complete Mon..Sun week (same convention as month/quarter/year), and the weekly cron moved Sunday → Monday so the just-completed week is consolidated on time.
- **`ecodb-cell` reported permanently "unhealthy"**: the container inherits the api image's HTTP healthcheck (`curl :8080/health`) but the cell worker serves no HTTP. Healthcheck disabled for the cell service — the worker is PID 1, so container exit IS the liveness signal. A permanently-red healthcheck masks real failures.
- **Empty error strings on failed cell runs**: `str(e)` of a message-less exception is `""`, leaving failed runs undebuggable. `_fail_run` now records the exception type name when the message is empty.

### Changed

- Image tags: `ecodb-api` 0.24.0 → 0.25.0, `ecodb-mcp` 1.6.0 → 1.8.0 (compose tag was stale at 1.6.0 while CLAUDE.md claimed 1.7.0; realigned).

## [1.3.0] — 2026-06-11

### Added — Memory Agent

The metacognition engine (v2.0) produced clusters, narratives, foresights and skills, but nothing could read or configure them. v1.3 closes that loop: cells become **configurable from the dashboard**, their output becomes **readable and searchable**, and LLM provider keys are **managed and encrypted**. Schema `5.2.0` → `5.3.0`.

- **Configurable cells** — cell workers no longer run on hardcoded schedules and prompts. Each cell task (per agent, per type, per temporal level) reads its model, provider, prompt template and cron schedule from the database, editable live without a container restart.
  - `cell_task_configs` table — per `(agent, cell_type, level)` config. Partial unique index handles `NULL` levels (foresight/skill) correctly.
  - `cell_prompt_templates` table — reusable prompt texts. One default per `cell_type` (partial unique index). The four built-in cell prompts (weekly consolidation, higher consolidation, foresight, skill distillation) are seeded as editable templates.
  - Cron scheduling via `croniter` replaces the hardcoded main loop. A 15-minute frequency floor prevents accidental cell storms.
  - Built-in cells honor their config's model/provider/template through an ambient run context — set once per run, read by every LLM call and prompt builder.
- **Cluster access** — the fractal memory is now reachable.
  - `POST /api/v1/clusters/search` — semantic search over cluster centroids (cosine + label BM25). Ownership-scoped: without an explicit `agent_identifier`, non-super actors see only generic (`SIN_AUTOR`) clusters — intimate narratives never surface in general queries.
  - `GET /api/v1/clusters/telescopic` — an agent's fractal memory chain (weekly → monthly → quarterly → yearly) for boot-time self-context.
  - `POST /search` gains `cluster_mode` (`none` / `include` / `mixed`): enrich results with related clusters, or interleave memories and clusters in one ranked list.
- **LLM provider keys** — `llm_provider_keys` table stores API keys encrypted at rest (Fernet). CRUD at `/api/v1/providers` (super-only), masked on read. A model router resolves the decrypted key per provider (DeepSeek, Anthropic) with env-var fallback; graceful, diagnostic degradation on key rotation.
- **Generic cell handler** — arbitrary custom `cell_type` values run through a generic handler (load template → inject agent context → call model → store result), enabling agentic task definitions beyond the three built-in cells.
- **Agent management** — `GET/POST /api/v1/agents` with summary stats (config counts, cluster counts, last run); `PATCH` extended with `display_name`/`description`.
- **6 new MCP tools** + `search` extension (32 → 38): `search_clusters`, `list_clusters`, `read_cluster`, `get_briefing`, `get_telescopic_view`, `narrate_cluster`, plus `cluster_mode` on `search`. The `ecodb-langchain` SDK exposes them natively (9 → 13 curated tools) and via full MCP parity.
- **Dashboard "Memory Agent" page** — standalone page, four tabs (Briefing, Configs, Clusters, Telemetry) with live SSE updates, cell configuration, cluster browsing, and prompt template editing.

### Security

- Prompt templates rendered with a hardened formatter that blocks attribute/index traversal (`{x.__class__...}`), preventing in-memory secret exfiltration through a poisoned template.
- `ENCRYPTION_KEY` validated at startup (production refuses to start without a valid Fernet key); generated by `setup.sh` / `setup.ps1`.
- `cell_type` and `provider` constrained to `^[a-z0-9_]+$` — no path traversal, no null bytes.
- Cluster source/parent traversal scoped by `agent_id` — no cross-agent leak through telescopic graph walks.
- `httpx` request logging pinned to `WARNING` so provider keys never leak under `DEBUG`.

### Changed

- Schema version: `5.2.0` → `5.3.0`.
- `api/requirements.txt`: `croniter>=2.0`, `cryptography>=42.0`.
- `docker-compose.yml`: `ENCRYPTION_KEY` passed to `api` and `ecodb-cell`.
- `api/Dockerfile`: `cell_configs.py`, `cell_templates.py`, `crypto.py`, `providers.py` added to COPY.
- `cell_runs.cell_type` CHECK constraint removed to allow custom cell types.

### Cell model & prompts

- Default cell model is **`deepseek-v4-pro`** (a reasoning model). `CELL_LLM_TIMEOUT` defaults to no timeout — long higher-level narratives can take minutes; `recover_stuck_runs` (60 min) is the safety net.
- The three higher-consolidation levels use **separate, level-adapted prompts** instead of one shared template:
  - Monthly — 1500-2000 words, five thematic arcs, recent texture.
  - Quarterly — 2500-4000 words, which patterns persisted across the season.
  - Yearly — 4000-6000 words, the year's transformation (who you were vs who you are).
- Telescopic view loads **oldest-first** (yearly → quarterly → monthly → weekly) plus the last 3 days of raw memories, so an agent boots its fractal memory chronologically.

### Fixed

- Scheduled (cron/catch-up) consolidation no longer fails silently: the `ecodb_cell` role was missing INSERT/UPDATE grants on `memory_clusters.narrative/narrated_at`, `memories.visibility`, and `cell_runs.prompt_version/model`. The cell now writes its own narrative as the agent (marked `cell_generated`).
- `cell_runs.model` and `cell_runs.prompt_version` record the **config's** model/template, not the global default — model/prompt auditing now reflects what actually ran.
- Prompt templates with literal JSON in their body no longer crash the formatter (braces escaped; hardened `_safe_format`).
- Generic custom cell types record their config model on manual trigger; skill-distillation idempotency uses a stable week-end (no duplicate on cross-day restart).

### Notes

- Fresh-install seed creates configs for existing agents; new agents are picked up on the next API restart (the seed re-runs idempotently each boot).
- `ENCRYPTION_KEY` rotation requires re-encrypting stored provider keys.

## [1.2.5] — 2026-06-09

### Added
- **Metacognition v2.0** — EcoDB now thinks about its own memories. Schema `5.1.1` → `5.2.0`.
- **Cell worker** (`api/cell_worker.py`): 3 autonomous cells in one Docker service (profile `with-metacognition`):
  - **Consolidation** (weekly): clusters memories by semantic + graph affinity using agglomerative clustering with percentile-normalized distances. Stacks telescopically: weekly → monthly → quarterly → yearly.
  - **Foresight extraction** (daily): scans recent memories for temporal signals (deadlines, events) via LLM. Auto-populates `foresight_start`/`foresight_end`.
  - **Skill distillation** (weekly): groups solved cases by task type, extracts reusable skills when 3+ cases exist with ≥60% success rate. Generates failure warnings for patterns with 3+ failures.
- **Identity evolution**: cell detects divergences between observed behavior (memory patterns) and declared identity (agent_identity fragments). Creates `identity_tension` memories with rate limiting (max 1/run, 30-day cooldown on dismiss).
- **Authorship frontier**: `narrative` column in `memory_clusters` can only be written by agent owner. Enforced at 3 levels: PostgreSQL GRANT column-level (ecodb_cell blocked), CI test, API ownership check. No trigger (pg_restore compatibility).
- **Briefing endpoint** (`GET /api/v1/briefing`): agent startup context with 4 sections — active foresights (urgency-scored), identity tensions, pending clusters, telescopic summary (4 weekly + 3 monthly + 4 quarterly + all yearly, active only).
- **22 new endpoints**: clusters (8), briefing (3), foresights (1), cases (1), skills (3), cells (2), stats/metacognition (1), agents observed-identity (1), agents tensions (2).
- **5 endpoint extensions**: `POST /memories` (+foresight, +metadata JSONB, +ownership check, +auto-tag case_candidate), `GET /memories` (+5 response fields), `POST /search` (+related_clusters via centroid + BM25 label match).
- **Memory types** `caso` and `skill` with per-type metadata validation (caso requires task_type + success; skill requires task_signature + steps).
- **Agent cognition classes**: `PATCH /agents/{id}` with `cognition_class` (narrative/work/mixed). Determines clustering threshold (0.45 narrative, 0.55 work).
- **DB role `ecodb_cell`**: least-privilege PostgreSQL role for cell worker. Cannot read `api_keys`, cannot write `narrative`. Column-level GRANTs. RLS on `cell_runs`.
- **Tables**: `memory_clusters` (UUID[] member_ids cap 500, source_ids cap 200, centroid vector(512), status state machine), `cell_runs` (telemetry with advisory lock idempotency).
- **Batch visibility** (`precompute_read_visibility` + `check_read_memory`): eliminates N+1 `can_read_memory` queries across all metacognition list endpoints.
- **5 SQL migrations**: foresight columns, metadata JSONB + GIN, caso/skill enum values, cognition_class, memory_clusters + cell_runs + ecodb_cell role + GRANTs.

### Changed
- Schema version: `5.1.1` → `5.2.0`.
- CORS: added `PATCH` to `allow_methods`.
- `docker-compose.yml`: `ecodb-cell` service (profile `with-metacognition`), postgres `command` for cell password, 5 new initdb.d mounts for fresh install at 5.2.0.
- `api/Dockerfile`: 7 new files in COPY list, `numpy>=1.26` + `scipy>=1.12` in requirements.txt.
- `api/memories.py`: ownership check blocks non-super users from writing to system agents (user_id=NULL). Metadata null bytes validated via recursive dict check (not json.dumps).
- `api/agents.py`: tension status stored as past tense (`resolved`/`dismissed`) to align with GET query filters.
- `.env.example`: cell worker env vars documented (CELL_LLM_KEY, CONSOLIDATION_ALPHA, thresholds).

### Fixed
- Ownership bypass on NULL-owner agents (any user could create memories for system agents like SIN_AUTOR).
- IDOR cross-agent tension mutation (Lead could dismiss tensions of other agents in same workspace).
- Prompt injection in identity fragments fed to LLM (sanitization + data/instruction delimiters).
- Null bytes in metadata passing validation (json.dumps escapes \x00 as \u0000, check never fired).
- Stale loop variable in SSE cluster.created broadcasts (all events reported last cluster's member_count).
- Ambiguous `created_at` column in cells.py cursor pagination JOIN query.
- `foresight_end` without upper bound allowed permanent foresights (now capped at 2 years).

## [1.2.0] — 2026-06-05

### Added
- **Migration runner** (`api/migrations.py`): idempotent SQL migrations on every API startup. Advisory lock serializes concurrent startups. Failure aborts startup — a broken schema never silently serves traffic.
- **Docker entrypoint** (`api/entrypoint.sh`): gosu-based entrypoint fixes media volume ownership automatically at container start. Eliminates manual `chown` post-deploy.
- **Schema version test** (`api/tests/test_health.py`): `test_schema_version_matches_db` asserts DB schema matches `settings.SCHEMA_VERSION`; auto-skips without postgres.
- **Dashboard 5xx error sanitization**: server errors return `"Server error (N). Check server logs."` — no raw exception detail leaked to the UI (info-disclosure guard).
- **`INTERNAL_BROADCAST_SECRET` auto-generated**: setup scripts (`setup.sh`, `setup.ps1`) now generate and append the secret on first run. Duplicate-safe (grep/Select-String guard).

### Changed
- `docker-compose.yml`: `INTERNAL_BROADCAST_SECRET` hardcoded default removed — must be set explicitly. `./sql:/app/sql:ro` volume mount added so migration runner can read SQL files.
- `api/settings.py`: ENVIRONMENT default `"production"` → `"development"`. CORS default port corrected `8081` → `8091`. `validate_production_secrets()` now warns (non-fatal) if `INTERNAL_BROADCAST_SECRET` is unset or too short in production.
- `.env.example`: `INTERNAL_BROADCAST_SECRET` documented.
- `CLAUDE.md`: migration convention section added; schema version updated to `5.1.1`; release updated to `v1.1.1`.

### Fixed
- `api/Dockerfile`: `migrations.py` added to explicit COPY list (was missing — would crash at import).
- API_VERSION docstring corrected from `0.1.0` to `0.9.0`.
- `dashboard/src/pages/Settings.tsx`: stale `tag="v0.9"` prop removed.
- `mcp/server.py` docstring updated from "31-tool" to "32-tool".

## [1.1.1] — 2026-06-04

### Added
- **Schema v5.1.1** (`sql/migrate_5.1.0_to_5.1.1.sql`): `graph_clusters` table for Louvain communities, `name_canonical` index, `grace_until` on memories.
- **AGE sync triggers** (`sql/trigger_age_sync.sql`): SQL→AGE graph auto-sync on entity insert/update/delete.
- **Retype entity**: change entity type from Ontology Console.
- **Alias merge direction**: `reverse` flag on `PUT /admin/alias-candidates/{id}` — merge target INTO source instead of source INTO target, with Survives/Absorbed labels in the UI.

### Changed
- Dashboard Ontology Console: alias review with directional controls and invert button.
- Schema version target: `5.1.0` → `5.1.1`.

## [1.1.0] — 2026-06-02

### Added
- **Alias candidates auto-generation**: `detect_alias_candidates()` now called from `link_entities_from_content()` — candidates created automatically on every `save_memory`, not just manual scans.
- **Manual alias scan**: `POST /admin/alias-candidates/scan` with configurable `threshold`, `max_per_name`, `name_filter`, `dry_run`.
- **Undo merge**: `POST /admin/undo-merge` + MCP `undo_merge` tool.
- **Dashboard Ontology Console**: entity dictionary management, predicate CRUD, full alias review flow.
- **`get_relevant_context` MCP tool**: returns formatted context block for LLM consumption (context injection).

### Changed
- Alias similarity threshold `0.80` → `0.65` (captures near-duplicates like `DeepSeek` ↔ `DeepSeek V4`, sim=0.75).
- Rejected alias candidates no longer re-proposed on subsequent scans.

## [1.0.0] — 2026-06-01

### Added
- **Desktop dashboard** (Electron + React 18 + Vite + TypeScript + Tailwind): Command Center, Knowledge Explorer, Graph Studio, Decisions Inbox, Ingestion, Ontology Console, Settings.
- **Graph Studio**: interactive force graph — pan, zoom, expand neighbors, merge entities with optional alias flag.
- **Ingestion panel**: upload documents, real-time SSE status (pending → indexed).
- **Command Center**: attention inbox (stale memories, alias candidates, unconfirmed relations, low-trust docs), live activity stream, knowledge health, ingestion pipeline stats.
- **Backend endpoints for dashboard**: `GET /graph/all`, `POST /admin/merge-entities`, `GET /api/v1/stats/timeline`, `PUT /memories/{id}/staleness`, `POST /memories/preview`, `GET /graph/clusters`, `POST /documents/upload`.
- **`POST /admin/attention-inbox/summary`** + `/details`: org-scoped governance inbox.

## [0.9.5] — 2026-06-01

### Added
- **Louvain community detection**: SQL-based pre-filtering for graph cluster queries.
- **SSE org-scoped broadcast**: `/events/broadcast` restricted per org; worker events include `organization_id`.
- **Method-aware rate limiting**: separate limits for read vs. write operations.
- **Trigger verification tests**: test coverage for AGE sync triggers.

### Changed
- `search()` excludes requesting user's own documents from results.
- Graph org scoping architecture documented in `docs/architecture/`.

### Fixed
- 10 mechanical fixes from deep hunt v0.9 (audit log gaps, CORS consistency, header normalization).

## [0.9.0] — 2026-06-01

### Added
- **Multi-tenant: organization_id in JWT for all roles** — Workers, Leads, CEOs all carry `organization_id` in JWT (was CEO-only). All permission checks and audit records use it for org scoping.
- **API key rotation** (`POST /auth/api-keys/{key_id}/rotate`): new key issued, old key enters configurable grace period (1-720h, default 24h). Zero-downtime rotation with `SELECT FOR UPDATE` serialization. Max 3 active keys per user.
- **API key listing org-scoped** (`GET /auth/api-keys`): CEO sees org keys only, super sees all, others see own.
- **CEO admin operations** — 7 endpoints now CEO-accessible with org scoping: alias_candidates (list + review), merge_entities, undo_merge, trust_tier, confirm_related_docs, graph_vocabulary. Gated by `_check_admin_op` with fail-closed on orphaned entities.
- **Graph discovery permission pre-filter** — `visible_project_ids` applied before `[:20]` truncation in search graph discovery path.
- **Rate limiting headers**: `Retry-After` on 429, `X-RateLimit-Limit` + `X-RateLimit-Remaining` on all responses. JWT verified with real secret (prevents rate bucket spoofing).
- **Multi-tenant test suite**: `api/tests/test_multitenant.py` — 16 tests covering cross-org isolation.
- **Migration guide**: `docs/migration-v0.8-to-v0.9.md` — step-by-step with JWT invalidation procedure.
- **MCP --transport CLI arg**: `mcp/server.py` accepts `--transport stdio` for Claude Desktop compatibility (fixes port conflict when using `docker exec`).

### Changed
- **Audit log extended** — all mutation endpoints now write `audit_log` with `organization_id` (~40 calls across 14 files): memories (create, update, delete), projects (create, update, delete, leads), teams (create, update, delete, members, resources), workspaces (create, update, delete), agents (save_identity), auth (create_api_key, rotate_api_key), documents (register, reindex, delete), events (agent_session), graph (save_triple, save_triples_batch, delete_triple), admin (redistribute, merge, undo_merge, trust_tier, confirm_related_docs, entity_dictionary CRUD, stop_entities CRUD, merge_via_alias_review), users (update_preferences).
- **Schema v5.1.0** (`sql/migrate_5.0.1_to_5.1.0.sql`, idempotent, with rollback script):
  - `users.organization_id` — denormalized cache, auto-propagated via triggers on workspace_leads/project_members
  - `api_keys.replaced_by_key_id`, `api_keys.grace_until` — rotation chain + grace period
  - `teams.organization_id` — populated via team_resources→projects→workspaces
  - `audit_log.organization_id` — org attribution for forensics
  - 4 new triggers: `propagate_user_org_id` (workspace_leads + project_members), `check_team_org_consistency` (team_members + team_resources)
- **IDOR oracle prevention** — admin endpoints return unified 404 for both "not found" and "wrong org" (no 403 that reveals cross-org existence).
- **/events/broadcast** restricted to super JWT or internal secret (was any Bearer token).

### Security
- 3 adversarial loops per reviewer (adv-code + adv-seg). ~35 findings resolved.
- Grace-expired API keys auto-deactivated on first failed auth attempt (no zombie active keys).
- Re-rotation of grace-period keys blocked (409 — prevents split successor chains).
- Rate limiter JWT signature verified (prevents bucket spoofing via forged tokens).

## [0.8.6] — 2026-05-31

### Security
- **Graph discovery permission bypass** (`search.py` GC1): `check_visibility()` now applied when fetching graph-discovered memories — workspace scoping, CEO status, and lead permissions were previously bypassed (C1+H1)
- **MCP server crash on validate_link**: `validate_link` tool now wrapped in try/except; unhandled `RuntimeError` previously crashed the entire MCP server (C8)
- **IDOR oracle fix — validate_link API** (`memories.py`): missing memory returns 403 instead of 404, preventing existence enumeration (VS2)
- **IDOR oracle fix — unarchive_memory API** (`memories.py`): same fix — 403 instead of 404 for missing memories (VS1)
- **Path traversal in validate_link MCP tool**: UUID format validated before use; `quote()` now uses `safe=''` to encode all special characters including `/` (VS3)

### Infrastructure
- **MCP media volume mounted** (`docker-compose.yml`): MCP service now has `ecodb_media` volume mounted for `view_image` and image save support (C2)
- **MCP startup without API key**: `ECODB_API_KEY` gets empty default `:-` so MCP starts on first boot before key is generated (C7)
- **MCP media volume writable**: changed from `:ro` to `:rw` — required for `save_memory(image_path=...)` (BC1)
- **Backup/restore container name**: default corrected to `ecodb-postgres` in `backup.sh` and `restore.sh` (C3+C10)
- **NER version pinning** (`ner/Dockerfile`): `fastapi==0.118.0`, `uvicorn[standard]==0.40.0`, `gliner==0.2.26` — prevents rebuild drift (C4)
- **NER user/group standardized** (`ner/Dockerfile`): dedicated `nergroup` GID 1001, `neruser` UID 1000 — consistent with api/embeddings services (C5+VB1)
- **MCP dependency cap**: `mcp[cli]>=1.0.0,<2.0.0` prevents accidental major-version upgrade (C6)

### Robustness
- **search() input validation**: `limit` (1–100) and `deep_factor` (1–10) validated before API proxy (H13)
- **search_recent() tag param**: corrected `tag` → `tags` to match API contract (H14)
- **AGE hop retry**: `expand_by_graph` uses `continue` instead of `break` — hop=2 still attempted if hop=1 fails (H2)
- **AGE node creation race**: `_ensure_node` wraps fallback `_age_create` in try/except for defense-in-depth against concurrent duplicate creation (H4)
- **Worker stuck document recovery**: `recover_stuck_documents()` runs at worker startup — resets or fails documents stuck in `processing` after a process crash (H5)

### Documentation
- README: MCP tool count updated to 32 (was 22+)
- README: stdio transport config example added
- Spanish runtime error strings translated to English (B6)
- `backup.sh` / `restore.sh` header comments corrected to `ecodb-postgres` (IC2+OBS1)
- `json.dumps` calls in `search()` use `ensure_ascii=False` consistently (IC4)

## [0.8.5] — 2026-05-27

### Added
- **10-stage GAMR pipeline** — cross-encoder reranker as Etapa 10 (MiniLM-L-6-v2, SHA-pinned, fail-closed)
- **UltraSearch** — `deep_factor` parameter in search API (default=2, max=10). Multiplies internal candidate pool without changing result count. `search(limit=5, deep_factor=4)` returns 5 results with K=20 quality
- **MAX_FETCH_K=200** hard cap prevents DoS amplification via deep_factor
- **Reranker model allowlist** — only pre-approved models can load (supply chain protection)
- **Reranker safetensors enforcement** — prevents pickle RCE via model weights
- **Chunked benchmark scripts** — `run_benchmark_chunked.py` (5-turn windows, overlap 1, session dedup) and `run_benchmark_query_only.py` (K ablation without re-ingestion)
- Differentiated GAMR freshness weights by query type (factual/contextual=0.08, historical=0.02, analytical=0.05)

### Changed
- **All 32 MCP tools renamed from Spanish to English** — `buscar`→`search`, `guardar_memoria`→`save_memory`, `vecinos`→`neighbors`, etc. Breaking change for existing CLAUDE.md references (all updated)
- GAMR_WEIGHTS_BM25 dict now actually connected to `compute_composite_score` (was dead code)
- Reranker pre-cached in Docker image with SHA pin (eliminates first-request download delay)
- Content truncated to 2000 chars before cross-encoder (prevents CPU spike on large memories)

### Fixed
- **GLiNER/NER in search path** — entity extraction was silently failing (bare `except` swallowing errors). Now logs WARNING and degrades gracefully
- UltraSearch limit enforcement — results count now exactly matches `limit` after graph_discovery and document chunk appends
- `deep_factor` correctly wired to SQL LIMIT (was computed but not used)
- Dockerfile pre-cache SHA matches runtime revision (HF cache key mismatch caused re-download)
- Dockerfile cache file ownership (pre-cache ran as root, apiuser couldn't write metadata)

### Benchmarks (LoCoMo, 10 conversations, ~1982 queries)
- Baseline (monolithic sessions): R@5=0.769, R@10=0.894
- P1 reranker (no chunking): R@5=0.793, R@1=0.578
- **Chunked K=20: R@5=0.922, R@10=0.959** (+15.3pp from chunking alone)
- Chunked K=10: R@5=0.906, R@10=0.931
- Chunked K=5: R@5=0.914, R@10=0.914

## [0.8.1] — 2026-05-21

### Fixed
- Media path validation broken after public release sanitization — `ver_imagen` and inline images in `buscar` failed with "media_path outside of media store"
- Hardcoded `C:\EcoDB\media` replaced with project-relative default (`<project>/media/`)
- Path traversal vulnerability in worker document validation — `startswith(allowed + "/")` replaced with `pathlib.is_relative_to()`
- Worker bridge empty-string trap — `WINDOWS_MEDIA_PREFIX=""` caused `startswith("")` to match all URIs
- Worker bridge forward-slash mismatch — separate handling for backslash and forward-slash URI variants
- Docker MCP container missing `ECODB_MEDIA_DIR` — project-relative default resolved to `/media` instead of `/app/media`

### Changed
- `setup.sh` now creates `media/` directory during bootstrap
- `.env.example` documents `ECODB_MEDIA_DIR` and `WINDOWS_MEDIA_PREFIX` for native MCP deployments

## [0.8.0] — 2026-05-19

First public release. EcoDB has been in production use since May 2026.

### Core
- PostgreSQL 16 + pgvector (HNSW) + Apache AGE knowledge graph
- GAMR search engine: 8-stage scoring pipeline (semantic, BM25, graph, freshness, weight, trust tiers, contradiction detection, cross-modal)
- JWT authentication with API key hashing (bcrypt + pepper)
- Role-based access: superuser, CEO, workspace lead, project member
- Rate limiting per endpoint category

### Memory System
- CRUD for memories with 7 types (momento, decision, acuerdo, tecnico, descubrimiento, observacion, referencia)
- Automatic embedding via Jina v4 (512-dim, Matryoshka)
- Multimodal: text and image memories with cross-modal search
- Soft delete with recycle bin
- Weight system with semantic attenuation

### Knowledge Graph
- Apache AGE for Cypher queries within PostgreSQL
- Automatic entity extraction (GLiNER NER)
- Entity linking with dictionary-first lookup
- Co-occurrence analysis, graph discovery mode
- Auto-sync triggers (SQL → AGE)

### Document Ingestion
- Pipeline: parse → chunk → NER → embed → graph
- PDF, DOCX, PPTX via Docling; audio via Whisper
- 960-token chunks, GLiNER sub-chunking
- LISTEN/NOTIFY async processing
- SSE event broadcasts for real-time status

### MCP Server
- 22+ tools via Model Context Protocol (SSE transport)
- Compatible with any MCP host (Claude Code, Cursor, Windsurf, etc.)
- Context injection for agent onboarding

### Agent Identities
- Ordered narrative fragments per agent
- Version history for identity evolution
- Multi-agent support with access scoping

### Infrastructure
- Docker Compose with 6 services
- GPU-accelerated embeddings (NVIDIA CUDA)
- Bootstrap script with automatic secret generation
- Optional demo dataset (meta-circular tutorial)
- Feature flags for GAMR components (BM25, HyDE, trust tiers, etc.)
