# GTK 3 security backport

This directory contains the MIT-licensed glib 0.18.5 crate from crates.io, SHA-256
`233daaf6e83ae6a12a52055f568f9d7cf4671dabb78ff9560ab6da230ce00ee5`. The only code change applies
[gtk-rs-core #1343](https://github.com/gtk-rs/gtk-rs-core/pull/1343) to VariantStrIter in
src/variant_iter.rs (RUSTSEC-2024-0429). GTK 3 requires glib 0.18. Check with
`cargo tree --locked --target x86_64-unknown-linux-gnu -i glib` from src-tauri. Remove this patch
once the GTK dependency accepts a fixed upstream version. Test literals use equivalent Unicode
escapes. Documentation and metadata follow local formatting.
