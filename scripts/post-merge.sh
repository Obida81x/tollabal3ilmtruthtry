#!/bin/bash
set -e
pnpm install --frozen-lockfile
# MySQL schema setup is explicit and only allowed on an empty database.
