# Reconstruction du codec SSTV WebAssembly

Le binaire `public/sstv.wasm` est compilé depuis la crate MIT
[`unexcellent/sstv`](https://github.com/unexcellent/sstv) v0.3.1, sans code
wfweb (GPL).

## Prérequis

- Rust stable ;
- cible `wasm32-unknown-unknown` ;
- la crate source dans `../sstv-crate` ou un chemin adapté.

## Construction

```bash
cargo build --manifest-path tools/sstv-wasm/Cargo.toml \
  --release --target wasm32-unknown-unknown
cp tools/sstv-wasm/target/wasm32-unknown-unknown/release/sstv_wasm.wasm public/sstv.wasm
```

Le wrapper `tools/sstv-wasm/lib.rs` expose l'encodage/décodage complet et
les 18 modes. Le chargeur navigateur est `public/sstv-wasm.js`.
