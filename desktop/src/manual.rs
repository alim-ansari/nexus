// Only the Linux x86_64 build accepts the Linux signed update format.
pub struct Staged(pub std::sync::Mutex<Option<()>>);
#[tauri::command]
pub fn app_version() -> String {
    env!("CARGO_PKG_VERSION").into()
}
#[tauri::command]
pub fn check_update() -> Result<(), String> {
    Err("Download a new build from GitHub Releases.".into())
}
#[tauri::command]
pub fn stage_update() -> Result<(), String> {
    check_update()
}
#[tauri::command]
pub fn install_update() -> Result<(), String> {
    check_update()
}
