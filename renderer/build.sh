#!/bin/sh
set -eu
cd "$(dirname "$0")"
compiler="${WASI_SDK_PATH:?Set WASI_SDK_PATH to an extracted WASI SDK}/bin/clang++"
"$compiler" --target=wasm32-wasip1 -std=c++20 -Wall -Wextra -Werror -O3 \
  -ffreestanding -fno-exceptions -fno-rtti -nostdlib resonance.cpp \
  -Wl,--no-entry,--export-memory,--export=particle_count,--export=particle_data_count,--export=particles \
  -Wl,--export=music_positions,--export=music_indices,--export=music_vertex_count,--export=music_triangle_count \
  -Wl,--export=games_positions,--export=games_indices,--export=games_vertex_count,--export=games_triangle_count \
  -Wl,--export=apps_positions,--export=apps_indices,--export=apps_vertex_count,--export=apps_triangle_count \
  -Wl,--export=video_positions,--export=video_indices,--export=video_vertex_count,--export=video_triangle_count \
  -Wl,--export=frame_uniforms,--export=update_frame,--export=render_frame \
  -o resonance.wasm
node - <<'JS'
const { readFileSync, writeFileSync } = require('node:fs');
const program = {
  wasm: readFileSync('resonance.wasm').toString('base64'),
  shader: readFileSync('resonance.wgsl', 'utf8'),
};
writeFileSync('resonance-data.js', 'globalThis.resonanceProgram = Object.freeze(' + JSON.stringify(program) + ');\n');
JS
