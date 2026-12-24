# Developer shortcuts. package.json scripts stay the source of truth for single
# commands; this file wraps them and adds multi-step workflows.
# Run `make` or `make help` to list targets. Works with GNU make and the BSD/macOS
# make 3.81 shipped with Xcode (no GNU-only syntax). Needs a POSIX shell.

SHELL := /bin/bash
.DEFAULT_GOAL := help

PNPM    ?= pnpm
COMPOSE ?= docker compose

IMAGE ?= nextjs-supabase-boilerplate

# Baked into the client bundle at image build time (see docs/operations/docker.md).
NEXT_PUBLIC_APP_URL  ?= http://localhost:3000
NEXT_PUBLIC_APP_NAME ?= Acme

# Set CONFIRM=1 to skip the prompt on destructive targets.
CONFIRM ?=

.PHONY: help
help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2} /^##@/ {printf "\n\033[1m%s\033[0m\n", substr($$0, 5)}' $(MAKEFILE_LIST)

##@ Setup

.PHONY: setup
setup: env install supabase-start docker-up ## First-time setup: .env, deps, Supabase stack, Redis
	@echo ""
	@echo "Next: copy the two keys printed above into .env, then run:"
	@echo "  APP_DB_PASSWORD=<16+ characters> make db-app-password   (and put the same password in DATABASE_URL)"
	@echo "  make db-seed        # local admin: admin@example.com / Admin123!"
	@echo "  make dev"

.PHONY: env
env: ## Create .env from .env.example (never overwrites)
	@if [ -f .env ]; then \
	echo ".env already exists, leaving it untouched."; \
	else \
	cp .env.example .env; \
	echo "Created .env. Fill in the Supabase keys and the app_server password."; \
	fi

.PHONY: install
install: ## Install dependencies (frozen lockfile, also installs Husky hooks)
	$(PNPM) install --frozen-lockfile

##@ Develop

.PHONY: dev
dev: ## Start the dev server on http://localhost:3000
	$(PNPM) dev

.PHONY: build
build: ## Production build (standalone output)
	$(PNPM) build

.PHONY: start
start: ## Serve the production build (run 'make build' first)
	$(PNPM) start

.PHONY: ui-add
ui-add: ## Add a shadcn/ui component: make ui-add c=dialog
	@test -n "$(c)" || { echo "Usage: make ui-add c=<component>"; exit 1; }
	$(PNPM) ui:add $(c)

##@ Quality

.PHONY: lint
lint: ## Lint and format check (Biome via Ultracite)
	$(PNPM) lint

.PHONY: format
format: ## Apply lint and format fixes
	$(PNPM) lint:fix

.PHONY: typecheck
typecheck: ## TypeScript check
	$(PNPM) typecheck

.PHONY: test
test: ## Unit tests (Vitest)
	$(PNPM) test

.PHONY: test-watch
test-watch: ## Unit tests in watch mode
	$(PNPM) test:watch

.PHONY: coverage
coverage: ## Unit tests with coverage
	$(PNPM) test:coverage

.PHONY: e2e
e2e: build ## End-to-end tests (builds first; needs 'make supabase-start' and a filled-in .env)
	$(PNPM) test:e2e

.PHONY: deps-check
deps-check: ## Architecture and unused-code rules (rev-dep)
	$(PNPM) deps:check

.PHONY: check
check: typecheck lint deps-check test ## Typecheck, lint, dependency rules and unit tests (run before a PR)

.PHONY: ci
ci: check ## Everything CI runs without Docker: check, build without env validation, audit
	SKIP_ENV_VALIDATION=1 $(PNPM) build
	$(PNPM) audit --prod --audit-level high

##@ Supabase and database

.PHONY: supabase-start
supabase-start: ## Start the local Supabase stack (Postgres, Auth, Storage, mail); needs Docker
	$(PNPM) supabase:start

.PHONY: supabase-stop
supabase-stop: ## Stop the local Supabase stack
	$(PNPM) supabase:stop

.PHONY: supabase-status
supabase-status: ## Show the local stack's URLs and keys
	$(PNPM) supabase:status

.PHONY: db-test
db-test: ## Database tests (pgTAP): RLS, grants, admin functions (needs the stack running)
	$(PNPM) db:test

.PHONY: db-app-password
db-app-password: ## Set the app_server password: make db-app-password APP_DB_PASSWORD=<16+ characters>
	@test -n "$(APP_DB_PASSWORD)" || { echo "Usage: make db-app-password APP_DB_PASSWORD=<16+ characters>"; exit 1; }
	APP_DB_PASSWORD="$(APP_DB_PASSWORD)" $(PNPM) db:app-password

.PHONY: db-generate
db-generate: ## Generate a migration from changes to src/**/db-schema.ts (policies and grants are hand-written)
	$(PNPM) db:generate

.PHONY: db-studio
db-studio: ## Open Drizzle Studio
	$(PNPM) db:studio

.PHONY: db-seed
db-seed: ## Create the local admin account (admin@example.com / Admin123!)
	$(PNPM) db:seed

.PHONY: db-reset
db-reset: ## DESTRUCTIVE: recreate the local database from the migrations (the app_server password is lost)
	@if [ "$(CONFIRM)" != "1" ]; then \
	read -r -p "This deletes ALL local Supabase data (users included). Continue? [y/N] " ans; \
	case "$$ans" in y|Y|yes|YES) ;; *) echo "Aborted."; exit 1;; esac; \
	fi
	$(PNPM) db:reset
	@echo "Database reset. Run 'make db-app-password' and 'make db-seed' again."

##@ Docker: Redis and images

.PHONY: docker-up
docker-up: ## Start Valkey and the Redis REST shim (rate limiting)
	$(COMPOSE) up -d --wait

.PHONY: docker-down
docker-down: ## Stop them
	$(COMPOSE) down

.PHONY: docker-ps
docker-ps: ## Show service status
	$(COMPOSE) --profile app ps

.PHONY: docker-logs
docker-logs: ## Follow service logs; limit with s=<service>, e.g. make docker-logs s=valkey
	$(COMPOSE) --profile app logs -f $(s)

.PHONY: docker-app
docker-app: ## Run the app image too, against the Supabase stack on the host (see README)
	$(COMPOSE) --profile app up -d --build

.PHONY: docker-app-down
docker-app-down: ## Stop everything including the app container
	$(COMPOSE) --profile app down

.PHONY: docker-build
docker-build: ## Build the app image (NEXT_PUBLIC_APP_URL / NEXT_PUBLIC_APP_NAME are baked in)
	docker build \
	--build-arg NEXT_PUBLIC_APP_URL="$(NEXT_PUBLIC_APP_URL)" \
	--build-arg NEXT_PUBLIC_APP_NAME="$(NEXT_PUBLIC_APP_NAME)" \
	-t $(IMAGE) .

.PHONY: docker-run
docker-run: ## Run the app image with --env-file .env on :3000 (see docs/operations/docker.md)
	docker run --rm -p 3000:3000 --env-file .env $(IMAGE)

##@ Cleanup

.PHONY: clean
clean: ## Remove build output and test artifacts (.next, coverage, reports)
	rm -rf .next coverage playwright-report test-results blob-report tsconfig.tsbuildinfo

.PHONY: clean-all
clean-all: clean ## clean + remove node_modules
	rm -rf node_modules
