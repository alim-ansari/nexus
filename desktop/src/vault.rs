use rusqlite::{params, Connection, OpenFlags};
#[cfg(unix)]
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};
pub type Res<T> = Result<T, String>;
pub fn root(app: &AppHandle) -> Res<PathBuf> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|_| "No application directory")?;
    fs::create_dir_all(&dir).map_err(|_| "Cannot create the application directory")?;
    #[cfg(unix)]
    fs::set_permissions(&dir, fs::Permissions::from_mode(0o700))
        .map_err(|_| "Cannot protect the application directory")?;
    Ok(dir)
}
fn stamp() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos()
}
pub fn write(path: &Path, bytes: &[u8], mode: u32) -> Res<()> {
    let dir = path.parent().ok_or("Invalid destination")?;
    let tmp = dir.join(format!(".nexus-{}-{}", std::process::id(), stamp()));
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    options.mode(mode);
    #[cfg(not(unix))]
    let _ = mode;
    let mut file = options
        .open(&tmp)
        .map_err(|_| "Cannot create the file here")?;
    if file
        .write_all(bytes)
        .and_then(|_| file.sync_all())
        .and_then(|_| fs::rename(&tmp, path))
        .is_err()
    {
        let _ = fs::remove_file(tmp);
        return Err("Cannot save the file. Check free space and permissions.".into());
    }
    if let Ok(d) = fs::File::open(dir) {
        let _ = d.sync_all();
    }
    Ok(())
}
fn connect(path: &Path, key: &str, create: bool) -> Res<Connection> {
    if key.len() != 64 || !key.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err("Invalid database key".into());
    }
    let mut flags = OpenFlags::SQLITE_OPEN_READ_WRITE;
    if create {
        flags |= OpenFlags::SQLITE_OPEN_CREATE;
    }
    let c = Connection::open_with_flags(path, flags).map_err(|_| "Cannot open database")?;
    c.execute_batch(&format!("PRAGMA key=\"x'{}'\"; PRAGMA temp_store=MEMORY; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;",key)).map_err(|_|"Database configuration failed")?;
    let _: String = c
        .query_row("PRAGMA cipher_version", [], |r| r.get(0))
        .map_err(|_| "SQLCipher required")?;
    Ok(c)
}
#[tauri::command]
pub fn profile(app: AppHandle) -> Res<Option<String>> {
    let path = root(&app)?.join("profile.json");
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path)
        .map(Some)
        .map_err(|_| "Cannot read the local profile".into())
}
#[tauri::command]
pub fn create_profile(app: AppHandle, key: String, header: String, archive: String) -> Res<()> {
    let dir = root(&app)?;
    let path = dir.join("vault.db");
    let meta = dir.join("profile.json");
    if path.exists() || meta.exists() {
        return Err("Existing profile detected. Unlock it before importing.".into());
    }
    let tmp = dir.join(format!("new-{}.db", stamp()));
    {
        let c = connect(&tmp, &key, true)?;
        c.execute_batch("CREATE TABLE vault(id INTEGER PRIMARY KEY CHECK(id=1), generation INTEGER NOT NULL, archive TEXT NOT NULL);").map_err(|_|"Cannot initialize database")?;
        c.execute("INSERT INTO vault VALUES(1,1,?1)", [archive])
            .map_err(|_| "Cannot initialize workspace")?;
    }
    #[cfg(unix)]
    fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600))
        .map_err(|_| "Cannot protect database")?;
    fs::hard_link(&tmp, &path).map_err(|_| "Cannot create database or another profile exists")?;
    let _ = fs::remove_file(tmp);
    if let Err(e) = write(&meta, header.as_bytes(), 0o600) {
        let _ = fs::remove_file(path);
        return Err(e);
    }
    Ok(())
}
#[tauri::command]
pub fn load_profile(app: AppHandle, key: String) -> Res<(i64, String)> {
    let c = connect(&root(&app)?.join("vault.db"), &key, false)?;
    c.query_row("SELECT generation,archive FROM vault WHERE id=1", [], |r| {
        Ok((r.get(0)?, r.get(1)?))
    })
    .map_err(|_| "Database locked or damaged. Check your backup.".into())
}
fn commit(dir: &Path, key: &str, generation: i64, archive: &str) -> Res<()> {
    let c = connect(&dir.join("vault.db"), key, false)?;
    let n = c
        .execute(
            "UPDATE vault SET generation=generation+1,archive=?1 WHERE id=1 AND generation=?2",
            params![archive, generation],
        )
        .map_err(|_| "Save failed. Check disk space.")?;
    if n != 1 {
        return Err("Another window changed this workspace. Lock and reopen it.".into());
    }
    Ok(())
}
#[tauri::command]
pub fn save_profile(app: AppHandle, key: String, generation: i64, archive: String) -> Res<()> {
    commit(&root(&app)?, &key, generation, &archive)
}
#[tauri::command]
pub fn snapshot(app: AppHandle, data: String, reason: String) -> Res<String> {
    if !["daily", "weekly", "restore", "update", "manual"].contains(&reason.as_str()) {
        return Err("Invalid backup type".into());
    }
    let dir = root(&app)?.join("Backups");
    fs::create_dir_all(&dir).map_err(|_| "Cannot create backups folder")?;
    let name = format!("NEXUS-{}-{}.nexus", reason, stamp());
    let path = dir.join(name);
    write(&path, data.as_bytes(), 0o600)?;
    if reason == "daily" || reason == "weekly" {
        let mut files: Vec<_> = fs::read_dir(&dir)
            .map_err(|_| "Cannot list backups")?
            .flatten()
            .filter(|f| {
                f.file_name().to_str().is_some_and(|s| {
                    s.starts_with(&format!("NEXUS-{reason}-")) && s.ends_with(".nexus")
                })
            })
            .map(|f| f.path())
            .collect();
        files.sort();
        for old in files.iter().rev().skip(14) {
            let _ = fs::remove_file(old);
        }
    }
    Ok(path.display().to_string())
}
#[tauri::command]
pub fn backup_folder(app: AppHandle) -> Res<String> {
    Ok(root(&app)?.join("Backups").display().to_string())
}
#[tauri::command]
pub async fn export_file(name: String, data: String) -> Res<bool> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let safe = Path::new(&name)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or("Invalid filename")?;
    let Some(path) = rfd::FileDialog::new().set_file_name(safe).save_file() else {
        return Ok(false);
    };
    let bytes = STANDARD.decode(data).map_err(|_| "Invalid export")?;
    write(&path, &bytes, 0o600)?;
    Ok(true)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn encrypted_and_atomic() {
        let dir = std::env::temp_dir().join(format!("nexus-{}", stamp()));
        fs::create_dir(&dir).unwrap();
        let path = dir.join("vault.db");
        let key = "ab".repeat(32);
        let c = connect(&path, &key, true).unwrap();
        c.execute_batch("CREATE TABLE vault(id INTEGER PRIMARY KEY,generation INTEGER,archive TEXT); INSERT INTO vault VALUES (1,1,'private-test-marker');").unwrap();
        drop(c);
        let bytes = fs::read(&path).unwrap();
        assert!(!bytes.starts_with(b"SQLite format"));
        assert!(!bytes.windows(19).any(|v| v == b"private-test-marker"));
        assert!(commit(&dir, &"cc".repeat(32), 1, "wrong").is_err());
        commit(&dir, &key, 1, "new").unwrap();
        assert!(commit(&dir, &key, 1, "stale").is_err());
        let v: String = connect(&path, &key, false)
            .unwrap()
            .query_row("SELECT archive FROM vault", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v, "new");
        fs::remove_dir_all(dir).unwrap();
    }
}

#[tauri::command]
pub fn rewrap_profile(app: AppHandle, key: String, expected: String, header: String) -> Res<()> {
    let path = root(&app)?.join("profile.json");
    if fs::read_to_string(&path).map_err(|_| "Cannot read profile")? != expected {
        return Err("The profile changed. Unlock again.".into());
    }
    let _ = load_profile(app, key)?;
    write(&path, header.as_bytes(), 0o600)
}
