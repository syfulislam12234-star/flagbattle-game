use std::fs;
use std::path::Path;

fn main() {
    let dist_index = Path::new("../dist/index.html");
    println!("cargo:rerun-if-changed=../dist/index.html");
    println!("cargo:rerun-if-changed=../dist");
    if dist_index.exists() {
        let size = fs::metadata(dist_index).map(|m| m.len()).unwrap_or(0);
        println!("cargo:warning=WFBR EMBED CHECK: ../dist/index.html found ({size} bytes)");
    } else {
        println!("cargo:warning=WFBR EMBED CHECK: ../dist/index.html NOT FOUND at build time");
    }
    let dep_tauri_dev = std::env::var("DEP_TAURI_DEV").unwrap_or_else(|_| "unset".to_string());
    let custom_proto = std::env::var("CARGO_FEATURE_CUSTOM_PROTOCOL").unwrap_or_else(|_| "unset".to_string());
    println!("cargo:warning=WFBR PROTOCOL CHECK: DEP_TAURI_DEV={dep_tauri_dev} CARGO_FEATURE_CUSTOM_PROTOCOL={custom_proto}");
    tauri_build::build()
}
