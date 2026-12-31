#!/bin/bash
set -e

EFL_DIR=$( cd -- "$( dirname -- "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )/../../..

cd "$EFL_DIR"
npx nx run moonmoon:typecheck-functions
npx nx run moonmoon:build:production

cd apps/moonmoon
npx wrangler d1 migrations apply moonmoon --remote
npx wrangler pages deploy --project-name moonmoon --branch main \
  --commit-message "Deploying moonmoon: see eflynch/efl for meaningful versioning"
