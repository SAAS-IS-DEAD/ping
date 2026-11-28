.DEFAULT_GOAL := check

.PHONY: install lint typecheck test build check dev prod e2e

install:
	npm --prefix apps/backend ci
	npm --prefix apps/frontend ci

lint typecheck test build:
	npm --prefix apps/backend run $@
	npm --prefix apps/frontend run $@

check: lint typecheck test

dev:
	docker compose -f compose.yaml -f compose.dev.yaml up --build

prod:
	docker compose build
	docker compose up -d

e2e:
	npm --prefix apps/frontend run e2e
