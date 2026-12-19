fn main() {
    // The desktop DLL has no public C ABI. MinGW otherwise auto-exports Rust
    // dependencies and can exhaust the PE ordinal range in debug builds.
    if std::env::var("TARGET").is_ok_and(|target| target.ends_with("-windows-gnu")) {
        println!("cargo:rustc-cdylib-link-arg=-Wl,--exclude-all-symbols");
    }
    tauri_build::build()
}
