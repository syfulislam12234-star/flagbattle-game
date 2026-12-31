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
    tauri_build::build()
}
