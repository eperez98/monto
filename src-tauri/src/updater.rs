//! In-app updates from GitHub Releases.
//!
//! * `check_update` asks the GitHub Releases API for the newest version
//!   (optionally including Beta pre-releases) and compares it with the
//!   running version using SemVer.
//! * `install_update` downloads the release zip (`Monto_<v>_x64.zip`),
//!   verifies it against the SHA-256 digest GitHub reports for the asset,
//!   extracts it with Windows' built-in `tar.exe`, checks the installer
//!   against the `SHA256SUMS.txt` inside the zip, launches it and closes
//!   Monto so files can be replaced. User data lives in %APPDATA% and is
//!   never touched by the installer.
//!
//! Network access only happens at startup (unless the user turns it off)
//! or when the user presses "Check for updates". Installing always needs their OK.

use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use tauri::{AppHandle, Emitter, Manager};

pub const REPO: &str = "eperez98/monto";
const UA: &str = concat!("Monto-Updater/", env!("CARGO_PKG_VERSION"));

#[derive(Debug, Deserialize)]
pub struct GhAsset {
    pub name: String,
    pub browser_download_url: String,
    #[serde(default)]
    pub size: u64,
    /// "sha256:<hex>", computed by GitHub when the asset is uploaded.
    #[serde(default)]
    pub digest: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct GhRelease {
    pub tag_name: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub body: Option<String>,
    #[serde(default)]
    pub prerelease: bool,
    #[serde(default)]
    pub draft: bool,
    #[serde(default)]
    pub published_at: Option<String>,
    #[serde(default)]
    pub html_url: String,
    #[serde(default)]
    pub assets: Vec<GhAsset>,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub version: String,
    pub current: String,
    pub name: String,
    pub notes: String,
    pub date: Option<String>,
    pub prerelease: bool,
    pub html_url: String,
    pub installer_name: String,
    pub installer_url: String,
    pub installer_size: u64,
    /// SHA-256 of the zip as reported by GitHub (hex, lowercase).
    pub sha256: Option<String>,
}

#[derive(Serialize, Clone)]
struct Progress {
    downloaded: u64,
    total: u64,
}

fn parse_tag(tag: &str) -> Option<Version> {
    let label = tag.trim().trim_start_matches(['v', 'V']);
    Version::parse(match label {
        "1.0.2c" => "1.0.2+3",
        "1.0.2.1a" => "1.0.4",
        _ => label,
    }).ok()
}

/// Release asset that carries the installer: `Monto_<version>_x64.zip`.
fn is_package(name: &str) -> bool {
    let n = name.to_lowercase();
    n.starts_with("monto_") && n.ends_with("_x64.zip")
}

/// Allow the current release only for an explicit reinstall.
fn pick_update(releases: &[GhRelease], current: &str, include_prerelease: bool, allow_current: bool) -> Option<UpdateInfo> {
    let cur = Version::parse(current).ok()?;
    releases
        .iter()
        .filter(|r| !r.draft)
        .filter_map(|r| parse_tag(&r.tag_name).map(|v| (v, r)))
        // A beta is recognised by its version (-beta.N), not only by GitHub's flag: releases are all marked Latest.
        .filter(|(v, r)| include_prerelease || (!r.prerelease && v.pre.is_empty()))
        .filter(|(v, _)| *v > cur || (allow_current && *v == cur))
        .filter_map(|(v, r)| {
            let inst = r.assets.iter().find(|a| is_package(&a.name))?;
            Some((v, r, inst))
        })
        .max_by(|a, b| a.0.cmp(&b.0).then_with(|| (a.1.tag_name == "v1.0.2.1a").cmp(&(b.1.tag_name == "v1.0.2.1a"))))
        .map(|(v, r, inst)| UpdateInfo {
            version: r.tag_name.strip_prefix('v').map_or_else(|| v.to_string(), str::to_owned),
            current: current.to_string(),
            name: r.name.clone().unwrap_or_else(|| r.tag_name.clone()),
            notes: r.body.clone().unwrap_or_default(),
            date: r.published_at.clone(),
            prerelease: r.prerelease || !v.pre.is_empty(),
            html_url: r.html_url.clone(),
            installer_name: inst.name.clone(),
            installer_url: inst.browser_download_url.clone(),
            installer_size: inst.size,
            sha256: inst.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).map(str::to_lowercase),
        })
}

/// Find the hash for `file` in a `sha256sum`-style listing.
pub fn expected_hash(sums: &str, file: &str) -> Option<String> {
    sums.lines().find_map(|l| {
        let mut it = l.split_whitespace();
        let hash = it.next()?;
        let name = it.next()?.trim_start_matches('*');
        (name == file && hash.len() == 64).then(|| hash.to_lowercase())
    })
}

use crate::net::agent;

/// Unzip the package with Windows' tar.exe and return the verified installer path.
fn extract_installer(zip: &std::path::Path, dir: &std::path::Path) -> Result<std::path::PathBuf, String> {
    let out = dir.join("paquete");
    std::fs::create_dir_all(&out).map_err(|e| e.to_string())?;
    let tar = std::env::var_os("SystemRoot").map(|r| std::path::PathBuf::from(r).join("System32").join("tar.exe")).unwrap_or_else(|| "tar.exe".into());
    let st = std::process::Command::new(tar).arg("-xf").arg(zip).arg("-C").arg(&out).status().map_err(|e| format!("No se pudo descomprimir: {e}"))?;
    if !st.success() { return Err("No se pudo descomprimir el paquete de actualizaciÃ³n".into()); }
    let sums = std::fs::read_to_string(out.join("SHA256SUMS.txt")).map_err(|_| "El paquete no incluye SHA256SUMS.txt")?;
    let exe = std::fs::read_dir(&out).map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .find(|n| n.to_lowercase().ends_with("-setup.exe"))
        .ok_or("El paquete no incluye el instalador")?;
    let expected = expected_hash(&sums, &exe).ok_or("El instalador no figura en SHA256SUMS.txt")?;
    let path = out.join(&exe);
    let got = format!("{:x}", Sha256::digest(std::fs::read(&path).map_err(|e| e.to_string())?));
    if got != expected { return Err("La verificaciÃ³n SHA-256 del instalador fallÃ³".into()); }
    Ok(path)
}

#[tauri::command]
pub async fn check_update(app: AppHandle, include_prerelease: bool, allow_current: Option<bool>) -> Result<Option<UpdateInfo>, String> {
    let current = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let url = format!("https://api.github.com/repos/{REPO}/releases?per_page=20");
        let body = agent()
            .get(&url)
            .set("User-Agent", UA)
            .set("Accept", "application/vnd.github+json")
            .call()
            .map_err(|e| format!("No se pudo consultar GitHub: {e}"))?
            .into_string()
            .map_err(|e| e.to_string())?;
        let releases: Vec<GhRelease> = serde_json::from_str(&body).map_err(|e| format!("Respuesta no vÃ¡lida: {e}"))?;
        Ok(pick_update(&releases, &current, include_prerelease, allow_current.unwrap_or(false)))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// `info` comes from the WebView, so it is not trusted: only accept the release
/// zip of this repository for the announced version (no other repo or file).
pub fn is_official_package(info: &UpdateInfo) -> bool {
    let v = &info.version;
    if !matches!(v.as_str(), "1.0.2c" | "1.0.2.1a") && Version::parse(v).is_err() { return false; }
    let name = format!("Monto_{v}_x64.zip");
    info.installer_name == name && info.installer_url == format!("https://github.com/{REPO}/releases/download/v{v}/{name}")
}

#[tauri::command]
pub async fn install_update(app: AppHandle, info: UpdateInfo) -> Result<(), String> {
    let handle = app.clone();
    let path = tauri::async_runtime::spawn_blocking(move || -> Result<std::path::PathBuf, String> {
        if !is_official_package(&info) {
            return Err("Origen de descarga no permitido".into());
        }
        let expected = info.sha256.clone().filter(|h| h.len() == 64).ok_or("GitHub no informÃ³ la suma SHA-256 del paquete; no se puede verificar la descarga")?;

        let resp = agent().get(&info.installer_url).set("User-Agent", UA).call().map_err(|e| format!("Error al descargar: {e}"))?;
        let total = resp.header("Content-Length").and_then(|v| v.parse().ok()).unwrap_or(info.installer_size);
        let dir = std::env::temp_dir().join("monto-update");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = dir.join(&info.installer_name);
        let mut file = std::fs::File::create(&path).map_err(|e| e.to_string())?;
        let mut reader = resp.into_reader();
        let mut hasher = Sha256::new();
        let mut buf = vec![0u8; 64 * 1024];
        let mut downloaded = 0u64;
        let mut last = 0u64;
        loop {
            let n = reader.read(&mut buf).map_err(|e| e.to_string())?;
            if n == 0 { break; }
            hasher.update(&buf[..n]);
            file.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            downloaded += n as u64;
            if downloaded - last > 256 * 1024 || downloaded == total {
                last = downloaded;
                let _ = handle.emit("update://progress", Progress { downloaded, total });
            }
        }
        file.flush().map_err(|e| e.to_string())?;
        drop(file);
        let got = format!("{:x}", hasher.finalize());
        if got != expected {
            let _ = std::fs::remove_file(&path);
            return Err("La verificaciÃ³n SHA-256 fallÃ³: la descarga estÃ¡ daÃ±ada o fue alterada".into());
        }
        extract_installer(&path, &dir)
    })
    .await
    .map_err(|e| e.to_string())??;

    // /P: passive install (progress bar, no questions; data in %APPDATA% is kept). /UPDATE: in-place update.
    // /R: the NSIS installer reopens Monto when it finishes.
    std::process::Command::new(&path).args(["/P", "/UPDATE", "/R"]).spawn().map_err(|e| format!("No se pudo iniciar el instalador: {e}"))?;
    if let Some(w) = app.get_webview_window("main") { let _ = w.hide(); }
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rel(tag: &str, pre: bool, assets: &[&str]) -> GhRelease {
        GhRelease {
            tag_name: tag.into(), name: None, body: Some(format!("notas {tag}")), prerelease: pre, draft: false, published_at: None, html_url: String::new(),
            assets: assets.iter().map(|a| GhAsset { name: a.to_string(), browser_download_url: format!("https://github.com/x/{a}"), size: 1, digest: Some(format!("sha256:{}", "A".repeat(64))) }).collect(),
        }
    }

    #[test]
    fn permits_reinstalling_the_latest_stable_build_only_when_requested() {
        let releases = [
            rel("v1.0.8-beta.1", true, &["Monto_1.0.8-beta.1_x64.zip"]),
            rel("v1.0.7", false, &["Monto_1.0.7_x64.zip"]),
            rel("v1.0.6", false, &["Monto_1.0.6_x64.zip"]),
        ];
        assert_eq!(pick_update(&releases, "1.0.6", false, false).unwrap().version, "1.0.7");
        assert!(pick_update(&releases, "1.0.7", false, false).is_none());
        assert_eq!(pick_update(&releases, "1.0.7", false, true).unwrap().version, "1.0.7");
        assert!(pick_update(&releases, "1.0.8", false, true).is_none());
    }

    #[test]
    fn ql_update_is_stable_and_newer_than_the_design_candidate() {
        let name = "Monto_1.0.8_x64.zip";
        let mut release = rel("v1.0.8", false, &[name]);
        release.name = Some("Monto 1.0.3A - QL Update".into());
        release.assets[0].browser_download_url =
            format!("https://github.com/{REPO}/releases/download/v1.0.8/{name}");
        let releases = [release];
        for current in ["1.0.7", "1.0.8-rc.1"] {
            let update = pick_update(&releases, current, false, false).unwrap();
            assert_eq!(update.version, "1.0.8");
            assert_eq!(update.name, "Monto 1.0.3A - QL Update");
            assert!(!update.prerelease);
            assert!(is_official_package(&update));
        }
    }

    #[test]
    fn ql_patch_is_available_to_1_0_3a_via_a_normal_update() {
        let name = "Monto_1.0.9_x64.zip";
        let mut release = rel("v1.0.9", false, &[name]);
        release.name = Some("Monto 1.0.3B — QL Update".into());
        release.assets[0].browser_download_url =
            format!("https://github.com/{REPO}/releases/download/v1.0.9/{name}");
        let releases = [rel("v1.0.8", false, &["Monto_1.0.8_x64.zip"]), release];
        let update = pick_update(&releases, "1.0.8", false, false).unwrap();
        assert_eq!(update.version, "1.0.9");
        assert_eq!(update.name, "Monto 1.0.3B — QL Update");
        assert!(is_official_package(&update));
        assert!(pick_update(&releases, "1.0.9", false, false).is_none());
        assert_eq!(pick_update(&releases, "1.0.9", false, true).unwrap().version, "1.0.9");
    }

    #[test]
    fn accepts_the_numeric_package_for_revision_1_0_2_2a() {
        let name = "Monto_1.0.5_x64.zip";
        let mut release = rel("v1.0.5", false, &[name]);
        release.name = Some("Monto 1.0.2.2A — Confianza".into());
        release.assets[0].browser_download_url = format!("https://github.com/{REPO}/releases/download/v1.0.5/{name}");
        let releases = [release];
        let update = pick_update(&releases, "1.0.4", false, false).unwrap();
        assert_eq!(update.version, "1.0.5");
        assert_eq!(update.name, "Monto 1.0.2.2A — Confianza");
        assert!(is_official_package(&update));
        assert!(pick_update(&releases, "1.0.5", false, false).is_none());
    }

    #[test]
    fn prefers_public_revision_over_the_legacy_alias() {
        let name = "Monto_1.0.2.1a_x64.zip";
        let mut public = rel("v1.0.2.1a", false, &[name]);
        public.assets[0].browser_download_url = format!("https://github.com/{REPO}/releases/download/v1.0.2.1a/{name}");
        let alias = rel("v1.0.4", false, &["Monto_1.0.4_x64.zip"]);
        let releases = [public, alias];
        let update = pick_update(&releases, "1.0.2+3", false, false).unwrap();
        assert_eq!(update.version, "1.0.2.1a");
        assert!(is_official_package(&update));
        assert!(pick_update(&releases, "1.0.4", false, false).is_none());
    }

    #[test]
    fn revision_c_uses_its_public_tag_and_stays_within_1_0_2() {
        let name = "Monto_1.0.2c_x64.zip";
        let mut release = rel("v1.0.2c", false, &[name]);
        release.assets[0].browser_download_url = format!("https://github.com/{REPO}/releases/download/v1.0.2c/{name}");
        let releases = [release];
        let update = pick_update(&releases, "1.0.2", false, false).unwrap();
        assert_eq!(update.version, "1.0.2c");
        assert!(is_official_package(&update));
        assert!(pick_update(&releases, "1.0.2+3", false, false).is_none());
        assert!(pick_update(&releases, "1.0.3", false, false).is_none());
    }

    #[test]
    fn picks_newest_stable_or_beta() {
        let rs = vec![
            rel("v0.4.8-beta.2", true, &["Monto_0.4.8-beta.2_x64.zip"]),
            rel("v0.4.8-beta.3", true, &["Monto_0.4.8-beta.3_x64.zip"]),
            rel("v0.5.0", false, &["Monto_0.5.0_x64.zip"]),
            rel("v0.6.0", false, &["notes.txt", "Monto_0.6.0_x64-setup.exe"]),
        ];
        assert_eq!(pick_update(&rs, "0.4.8-beta.2", true, false).unwrap().version, "0.5.0");
        assert_eq!(pick_update(&rs[..2], "0.4.8-beta.2", true, false).unwrap().version, "0.4.8-beta.3");
        assert!(pick_update(&rs[..2], "0.4.8-beta.2", false, false).is_none());
        assert!(pick_update(&rs, "0.5.0", true, false).is_none());
        let u = pick_update(&rs, "0.4.8-beta.2", false, false).unwrap();
        assert_eq!(u.sha256.as_deref(), Some("a".repeat(64).as_str()));
        assert_eq!(u.installer_name, "Monto_0.5.0_x64.zip");
    }

    #[test]
    fn betas_marked_latest_on_github_stay_in_the_beta_channel() {
        let rs = vec![rel("v0.6.0", false, &["Monto_0.6.0_x64.zip"]), rel("v0.7.1-beta.1", false, &["Monto_0.7.1-beta.1_x64.zip"])];
        assert!(pick_update(&rs, "0.6.0", false, false).is_none());
        assert_eq!(pick_update(&rs, "0.6.0", true, false).unwrap().version, "0.7.1-beta.1");
    }

    #[test]
    fn only_accepts_this_repos_release_zip() {
        let ok = |url: &str, name: &str, version: &str| is_official_package(&UpdateInfo {
            version: version.into(), current: "0.5.3-beta.6".into(), name: String::new(), notes: String::new(), date: None, prerelease: true,
            html_url: String::new(), installer_name: name.into(), installer_url: url.into(), installer_size: 1, sha256: None,
        });
        let good = format!("https://github.com/{REPO}/releases/download/v0.5.4-beta.7/Monto_0.5.4-beta.7_x64.zip");
        assert!(ok(&good, "Monto_0.5.4-beta.7_x64.zip", "0.5.4-beta.7"));
        assert!(!ok("https://github.com/attacker/repo/releases/download/v0.5.4-beta.7/Monto_0.5.4-beta.7_x64.zip", "Monto_0.5.4-beta.7_x64.zip", "0.5.4-beta.7"));
        assert!(!ok(&good, "Monto_0.5.4-beta.7_x64.zip", "0.9.0"));
        assert!(!ok(&good.replace(".zip", "-setup.exe"), "Monto_0.5.4-beta.7_x64.zip", "0.5.4-beta.7"));
        assert!(!ok(&format!("{good}?x=1"), "Monto_0.5.4-beta.7_x64.zip", "0.5.4-beta.7"));
    }

    #[test]
    fn stable_is_newer_than_its_beta() {
        let rs = vec![rel("v0.4.8", false, &["Monto_0.4.8_x64.zip"])];
        assert!(pick_update(&rs, "0.4.8-beta.2", false, false).is_some());
    }

    #[test]
    fn reads_sha256sums() {
        let h = "a".repeat(64);
        let sums = format!("{h}  Monto_0.5.0_x64-setup.exe\r\n{}  other.msi\n", "b".repeat(64));
        assert_eq!(expected_hash(&sums, "Monto_0.5.0_x64-setup.exe").as_deref(), Some(h.as_str()));
        assert!(expected_hash(&sums, "missing.exe").is_none());
    }

    #[cfg(windows)]
    #[test]
    fn extracts_and_verifies_installer_from_zip() {
        let dir = std::env::temp_dir().join(format!("monto-zip-test-{}", std::process::id()));
        let src = dir.join("src");
        std::fs::create_dir_all(&src).unwrap();
        let exe = b"fake installer";
        std::fs::write(src.join("Monto_9.9.9_x64-setup.exe"), exe).unwrap();
        std::fs::write(src.join("LEEME.txt"), "hola").unwrap();
        let hash = format!("{:x}", Sha256::digest(exe));
        std::fs::write(src.join("SHA256SUMS.txt"), format!("{hash}  Monto_9.9.9_x64-setup.exe
")).unwrap();
        let zip = dir.join("Monto_9.9.9_x64.zip");
        let st = std::process::Command::new("tar").args(["-a", "-c", "-f"]).arg(&zip).arg("-C").arg(&src).args(["Monto_9.9.9_x64-setup.exe", "SHA256SUMS.txt", "LEEME.txt"]).status().unwrap();
        assert!(st.success());
        let path = extract_installer(&zip, &dir.join("ok")).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), exe);

        // A tampered installer must be rejected.
        std::fs::write(src.join("Monto_9.9.9_x64-setup.exe"), b"tampered").unwrap();
        let bad = dir.join("bad.zip");
        std::process::Command::new("tar").args(["-a", "-c", "-f"]).arg(&bad).arg("-C").arg(&src).args(["Monto_9.9.9_x64-setup.exe", "SHA256SUMS.txt"]).status().unwrap();
        assert!(extract_installer(&bad, &dir.join("bad")).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
