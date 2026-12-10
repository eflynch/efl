#!/bin/bash
set -e

EFL_DIR=$( cd -- "$( dirname -- "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )/../../..

cd $EFL_DIR
npx nx run stems:build:production
rm -rf deployment/eflynch.github.io/stems
cp -r dist/apps/stems deployment/eflynch.github.io/stems
cd deployment/eflynch.github.io
git add --all stems
git commit -m "Deploying stems: see eflynch/efl for meaningful versioning"
git push origin master
