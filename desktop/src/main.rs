#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
#[cfg(all(target_os = "linux", target_arch = "x86_64"))]
mod updates;
#[cfg(not(all(target_os = "linux", target_arch = "x86_64")))]
#[path = "manual.rs"]
mod updates;
use updates::*;
mod vault;
use vault::*;
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            use tauri::Manager;
            let dir = root(app.handle()).map_err(std::io::Error::other)?;
            let lock = std::fs::File::options()
                .create(true)
                .truncate(false)
                .write(true)
                .open(dir.join("instance.lock"))?;
            if lock.try_lock().is_err() {
                rfd::MessageDialog::new()
                    .set_title("NEXUS")
                    .set_description(
                        "The workspace is already open. Switch to the existing NEXUS window.",
                    )
                    .show();
                std::process::exit(0);
            }
            app.manage(lock);
            Ok(())
        })
        .manage(Staged(std::sync::Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            profile,
            create_profile,
            rewrap_profile,
            load_profile,
            save_profile,
            export_file,
            backup_folder,
            snapshot,
            app_version,
            check_update,
            stage_update,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("Cannot start NEXUS");
}
