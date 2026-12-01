use std::env;
use std::path::PathBuf;
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=../../native/windows/resource.rc");
    println!("cargo:rerun-if-changed=../../native/windows/yujins-desk.ico");
    println!("cargo:rerun-if-changed=../../native/windows/yujins-desk.manifest");
    println!("cargo:rerun-if-changed=../../dist/yujins-desk-standalone.html");

    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if target_os == "windows" {
        let out_dir = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR"));
        let res_obj = out_dir.join("yujins_desk_res.o");
        let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
        let win_dir = manifest_dir.join("../../native/windows");

        let status = Command::new("x86_64-w64-mingw32-windres")
            .current_dir(&win_dir)
            .args([
                "--preprocessor=/usr/bin/cpp",
                "-O",
                "coff",
                "-i",
                "resource.rc",
                "-o",
                res_obj.to_str().expect("res_obj path"),
            ])
            .status()
            .expect("invoke x86_64-w64-mingw32-windres");

        assert!(status.success(), "windres failed compiling Windows resources");
        println!("cargo:rustc-link-arg={}", res_obj.display());
    }
}
