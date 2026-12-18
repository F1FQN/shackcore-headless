#!/bin/bash
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="$(cd "$ROOT/.." && pwd)"
RADE="$BASE/rade_c"
OPUS="$BASE/opus-wasm-src"
WF="$BASE/wfweb-review"
OUT="$ROOT/public/rade-v2.mjs"
. "$BASE/emsdk/emsdk_env.sh" >/dev/null 2>&1

SOURCES="
$RADE/src/rade_api.c
$RADE/src/rade_enc.c
$RADE/src/rade_dec.c
$RADE/src/rade_enc_data.c
$RADE/src/rade_dec_data.c
$RADE/src/rade_dsp.c
$RADE/src/rade_ofdm.c
$RADE/src/rade_bpf.c
$RADE/src/rade_acq.c
$RADE/src/rade_tx.c
$RADE/src/rade_rx.c
$RADE/src/rade_enc_v2.c
$RADE/src/rade_dec_v2.c
$RADE/src/rade_sync.c
$RADE/src/rade_enc_v2_data.c
$RADE/src/rade_dec_v2_data.c
$RADE/src/rade_sync_data.c
$RADE/src/rade_v2_ofdm.c
$RADE/src/rade_tx_v2.c
$RADE/src/rade_rx_v2.c
"
EXPORTED='["_wfweb_rade_init","_wfweb_rade_close","_wfweb_rade_n_features_in_out","_wfweb_rade_n_tx_out","_wfweb_rade_n_tx_eoo_out","_wfweb_rade_n_eoo_bits","_wfweb_rade_nin","_wfweb_rade_nin_max","_wfweb_rade_lpcnet_frame_size","_wfweb_rade_nb_total_features","_wfweb_rade_nb_features","_wfweb_rade_extract_features","_wfweb_rade_tx","_wfweb_rade_tx_eoo","_wfweb_rade_rx","_wfweb_rade_sync","_wfweb_rade_freq_offset","_wfweb_rade_snr","_wfweb_rade_set_eoo_bits","_wfweb_rade_fargan_reset","_wfweb_rade_fargan_warmup","_wfweb_rade_fargan_synth","_wfweb_rade_text_create","_wfweb_rade_text_destroy","_wfweb_rade_text_encode","_wfweb_rade_text_decode","_wfweb_rade_resampler_init","_wfweb_rade_resampler_destroy","_wfweb_rade_resampler_process","_malloc","_free"]'
RUNTIME='["cwrap","ccall","HEAPU8","HEAP16","HEAP32","HEAPF32"]'
emcc -O3 \
  -I"$RADE/src" -I"$OPUS" -I"$OPUS/include" -I"$OPUS/dnn" -I"$OPUS/celt" \
  -I"$WF/include" -I"$WF/src/audio/resampler" \
  -DIS_BUILDING_RADE_API=1 -DOUTSIDE_SPEEX=1 -DRANDOM_PREFIX=wf -DFLOATING_POINT=1 -DEXPORT= \
  -Wno-unused-parameter -Wno-implicit-function-declaration -Wno-incompatible-pointer-types \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=web,worker \
  -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=134217728 -s TOTAL_STACK=4194304 \
  -s EXPORTED_FUNCTIONS="$EXPORTED" -s EXPORTED_RUNTIME_METHODS="$RUNTIME" \
  -msimd128 -o "$OUT" \
  $SOURCES "$WF/src/audio/resampler/resample.c" "$WF/src/rade_text.c" "$ROOT/public/rade-v2/wfweb_rade_v2_wasm.c" "$OPUS/.libs/libopus.a"
ls -lh "$OUT" "${OUT%.mjs}.wasm"
