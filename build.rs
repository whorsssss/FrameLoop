fn main() {
    for path in ["ui", "tauri.conf.json", "app.manifest", "app.rc", "icons"] {
        println!("cargo:rerun-if-changed={path}");
    }
    let obj = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap()).join("app.o");
    assert!(std::process::Command::new("windres")
        .args(["app.rc", "-O", "coff", "-o"])
        .arg(&obj)
        .status()
        .unwrap()
        .success());
    println!("cargo:rustc-link-arg={}", obj.display());
}
