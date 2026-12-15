#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
clang --target=wasm32-unknown-unknown -std=c11 -O3 \
  -ffreestanding -fno-builtin -nostdlib \
  -Wl,--no-entry -Wl,--export-memory \
  -Wl,--initial-memory=131072 -Wl,--max-memory=67108864 \
  -Wl,--export=wasm_alloc -Wl,--export=wasm_free \
  -Wl,--export=hungarian_solve \
  -o hungarian.wasm hungarian.c
printf 'Compiled: %s bytes\n' "$(wc -c < hungarian.wasm)"
