// A release signs the platform, version and exact executable as one message.
// A network feed is optional. Its metadata alone never authorizes installation.
use crate::vault::{write, Res};
use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::{fs, io::Read, process::Command, sync::Mutex};
const VERSION: &str = env!("CARGO_PKG_VERSION");
const MAX: usize = 128 * 1024 * 1024;
const TARGET: &str = "NEXUS-LINUX-X86_64-1 ";
#[derive(Serialize, Deserialize, Clone)]
pub struct Release {
    version: String,
    notes: String,
}
pub struct Staged(pub Mutex<Option<(String, Vec<u8>)>>);
#[tauri::command]
pub fn app_version() -> String {
    VERSION.into()
}
fn version(s: &str) -> Res<[u32; 3]> {
    let numbers: Vec<u32> = s
        .split('.')
        .map(|x| x.parse::<u32>())
        .collect::<Result<_, _>>()
        .map_err(|_| "Invalid release version")?;
    numbers
        .try_into()
        .map_err(|_| "Invalid release version".into())
}
fn verify(bytes: &[u8], key: &VerifyingKey) -> Res<String> {
    if bytes.len() <= 64 || bytes.len() > MAX {
        return Err("Invalid update size".into());
    }
    let sig = Signature::from_slice(&bytes[..64]).map_err(|_| "Invalid signature")?;
    let payload = &bytes[64..];
    key.verify_strict(payload, &sig)
        .map_err(|_| "Signature verification failed. This file was not installed.")?;
    let (version, exe) = payload.split_at(
        payload
            .iter()
            .position(|c| *c == b'\n')
            .ok_or("Invalid update header")?,
    );
    let v = std::str::from_utf8(version)
        .map_err(|_| "Invalid header")?
        .strip_prefix(TARGET)
        .ok_or("Wrong update platform")?;
    if !exe.starts_with(b"\n\x7fELF") {
        return Err("Invalid executable".into());
    }
    if self::version(v)? <= self::version(VERSION)? {
        return Err("This is not a newer version.".into());
    }
    Ok(v.to_owned())
}
fn public_key() -> Res<VerifyingKey> {
    let bytes = STANDARD
        .decode(include_str!("../update.pub").trim())
        .map_err(|_| "Missing release key")?;
    VerifyingKey::from_bytes(&bytes.try_into().map_err(|_| "Invalid key length")?)
        .map_err(|_| "Invalid public key".into())
}
fn get(url: &str, file: &str, limit: usize) -> Res<Vec<u8>> {
    let base = url.trim_end_matches('/');
    if !base.starts_with("https://")
        || base.contains(['?', '#', '@'])
        || base.len() > 1024
        || base.chars().any(char::is_whitespace)
    {
        return Err("Use an HTTPS release folder without credentials or query parameters.".into());
    }
    let result = Command::new("curl")
        .args([
            "-q",
            "-fsSL",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "--max-time",
            "120",
            "--connect-timeout",
            "10",
            "--max-filesize",
            &limit.to_string(),
            "--url",
            &format!("{base}/{file}"),
        ])
        .output()
        .map_err(|_| "Install curl to enable network checks.")?;
    if !result.status.success() || result.stdout.len() > limit {
        return Err("Release unavailable. Check the address and connection.".into());
    }
    Ok(result.stdout)
}
#[tauri::command]
pub async fn check_update(url: String) -> Res<Option<Release>> {
    tauri::async_runtime::spawn_blocking(move || {
        let latest: Release = serde_json::from_slice(&get(&url, "linux.json", 65536)?)
            .map_err(|_| "Invalid release manifest")?;
        if version(&latest.version)? > version(VERSION)? {
            Ok(Some(latest))
        } else {
            Ok(None)
        }
    })
    .await
    .map_err(|_| "Update check failed")?
}
#[tauri::command]
pub async fn stage_update(
    url: Option<String>,
    state: tauri::State<'_, Staged>,
) -> Res<Option<Release>> {
    let Some(bytes) = tauri::async_runtime::spawn_blocking(move || -> Res<Option<Vec<u8>>> {
        if let Some(url) = url {
            return Ok(Some(get(&url, "NEXUS-linux.nexus-update", MAX)?));
        }
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Signed NEXUS update", &["nexus-update"])
            .pick_file()
        else {
            return Ok(None);
        };
        let mut bytes = vec![];
        fs::File::open(path)
            .map_err(|_| "Cannot open file")?
            .take((MAX + 1) as u64)
            .read_to_end(&mut bytes)
            .map_err(|_| "Cannot read file")?;
        Ok(Some(bytes))
    })
    .await
    .map_err(|_| "Could not read the update.")??
    else {
        return Ok(None);
    };
    let version = verify(&bytes, &public_key()?)?;
    *state.0.lock().map_err(|_| "Installer busy")? = Some((version.clone(), bytes));
    Ok(Some(Release {
        version,
        notes: String::new(),
    }))
}
#[tauri::command]
pub fn install_update(version: String, state: tauri::State<'_, Staged>) -> Res<()> {
    let (_, bytes) = state
        .0
        .lock()
        .map_err(|_| "Installer busy")?
        .take()
        .ok_or("Select an update first")?;
    if verify(&bytes, &public_key()?)? != version {
        return Err("The selected update changed.".into());
    }
    let payload = &bytes[64..];
    let exe = &payload[payload
        .iter()
        .position(|c| *c == b'\n')
        .ok_or("Missing header")?
        + 1..];
    let path = std::env::current_exe().map_err(|_| "Cannot find installation")?;
    let previous = fs::read(&path).map_err(|_| "Cannot read current version")?;
    write(&path.with_extension("previous"), &previous, 0o755)?;
    write(&path, exe, 0o755)
}
#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    #[test]
    fn only_signed_new_releases() {
        let signer = SigningKey::from_bytes(&[33; 32]);
        let sign = |v: &str| {
            let data = format!("{TARGET}{v}\n\x7fELF-test");
            let mut bytes = signer.sign(data.as_bytes()).to_bytes().to_vec();
            bytes.extend(data.as_bytes());
            bytes
        };
        let mut bytes = sign("9.0.1");
        assert_eq!(verify(&bytes, &signer.verifying_key()).unwrap(), "9.0.1");
        assert!(verify(&bytes, &public_key().unwrap()).is_err());
        assert!(verify(&sign(VERSION), &signer.verifying_key()).is_err());
        bytes[75] ^= 1;
        assert!(verify(&bytes, &signer.verifying_key()).is_err());
    }
}
