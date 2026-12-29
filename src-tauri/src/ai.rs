//! IA incluse : une petite IA et la transcription audio qui tournent sur l'ordinateur.
//!
//! - Les moteurs (llama.cpp et whisper.cpp, logiciels libres) et les modèles se téléchargent
//!   une seule fois, à la demande, dans le dossier de l'application. Chaque fichier est vérifié
//!   (empreinte SHA-256) avant d'être utilisé.
//! - Un seul modèle par rôle : en installer un nouveau supprime l'ancien (pas d'accumulation).
//! - Le moteur d'IA tourne en arrière-plan, sans fenêtre, accessible uniquement depuis
//!   l'ordinateur lui-même (127.0.0.1). Il s'arrête après 10 minutes sans utilisation
//!   et à la fermeture du logiciel.
//! - Rien n'est envoyé sur internet : seuls les téléchargements passent par le réseau.

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Emitter, Manager};

/// Fichier à télécharger : adresse, empreinte attendue, taille.
struct Asset {
    url: &'static str,
    sha256: &'static str,
    size: u64,
}

const LLAMA_ENGINE: Asset = Asset {
    url: "https://github.com/ggml-org/llama.cpp/releases/download/b13800/llama-b13800-bin-win-cpu-x64.zip",
    sha256: "a019e2390e76e5dcc7a09d851feff3f2cd707192878ac02ccdea655294060822",
    size: 27_821_078,
};
const WHISPER_ENGINE: Asset = Asset {
    url: "https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.0/whisper-bin-x64.zip",
    sha256: "b2ef45d9dae84df20437fd75346bd24e2f4ecc49f8292ca2545ab8890d342d89",
    size: 3_824_814,
};

/// Les modèles proposés. L'interface ne donne qu'un identifiant : l'adresse et l'empreinte
/// viennent toujours d'ici.
fn model(id: &str) -> Option<(&'static str, &'static str, Asset)> {
    // (rôle, nom du fichier, fichier)
    Some(match id {
        "leger" => ("llm", "Qwen3.5-2B-Q4_K_M.gguf", Asset {
            url: "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf",
            sha256: "aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223",
            size: 1_280_835_840,
        }),
        "conseille" => ("llm", "Qwen3.5-4B-Q4_K_M.gguf", Asset {
            url: "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/main/Qwen3.5-4B-Q4_K_M.gguf",
            sha256: "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4",
            size: 2_740_937_888,
        }),
        "rapide" => ("speech", "ggml-small-q5_1.bin", Asset {
            url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin",
            sha256: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
            size: 190_085_487,
        }),
        "precise" => ("speech", "ggml-large-v3-turbo-q5_0.bin", Asset {
            url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin",
            sha256: "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2",
            size: 574_041_195,
        }),
        _ => return None,
    })
}
const ALL_MODELS: [&str; 4] = ["leger", "conseille", "rapide", "precise"];

struct Server {
    child: Child,
    port: u16,
    model: PathBuf,
}

#[derive(Default)]
pub struct AiState {
    server: Mutex<Option<Server>>,
    last_used: Mutex<Option<Instant>>,
    busy: Mutex<()>,
}

static CANCEL: AtomicBool = AtomicBool::new(false);
static STOP: AtomicBool = AtomicBool::new(false);

fn root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("ia");
    std::fs::create_dir_all(dir.join("modeles")).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn threads() -> usize {
    let n = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
    (n / 2).clamp(2, 8)
}

fn hidden(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

fn exe(name: &str) -> String {
    if cfg!(windows) { format!("{name}.exe") } else { name.to_string() }
}

#[derive(Serialize, Clone)]
struct Progress {
    task: String,
    done: u64,
    total: u64,
    step: String,
}

fn emit(app: &AppHandle, task: &str, step: &str, done: u64, total: u64) {
    let _ = app.emit("ai-progress", Progress { task: task.into(), step: step.into(), done, total });
}

/// Télécharge un fichier en vérifiant son empreinte ; écrit d'abord un « .part ».
fn download(asset: &Asset, dest: &Path, progress: &dyn Fn(u64, u64)) -> Result<(), String> {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(20))
        .timeout_read(Duration::from_secs(60))
        .redirects(8)
        .user_agent("HRUltimate")
        .build();
    let resp = agent.get(asset.url).call().map_err(|e| format!("téléchargement impossible : {e}"))?;
    let total = resp.header("content-length").and_then(|v| v.parse().ok()).unwrap_or(asset.size);
    let part = dest.with_extension("part");
    let mut file = std::fs::File::create(&part).map_err(|e| e.to_string())?;
    let mut reader = resp.into_reader();
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    let (mut done, mut last) = (0u64, 0u64);
    loop {
        if CANCEL.load(Ordering::Relaxed) {
            drop(file);
            let _ = std::fs::remove_file(&part);
            return Err("annulé".into());
        }
        let n = reader.read(&mut buf).map_err(|e| format!("connexion coupée : {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        file.write_all(&buf[..n]).map_err(|e| format!("écriture impossible (disque plein ?) : {e}"))?;
        done += n as u64;
        if done - last > total / 200 + 1 {
            last = done;
            progress(done, total);
        }
    }
    drop(file);
    let got = format!("{:x}", hasher.finalize());
    if got != asset.sha256 {
        let _ = std::fs::remove_file(&part);
        return Err("le fichier téléchargé est abîmé ou modifié : réessayez".into());
    }
    std::fs::rename(&part, dest).map_err(|e| e.to_string())?;
    Ok(())
}

/// Installe un moteur : télécharge l'archive et la décompresse dans son dossier.
fn install_engine(app: &AppHandle, task: &str, asset: &Asset, dir: &Path, marker: &str) -> Result<(), String> {
    if dir.join(exe(marker)).exists() {
        return Ok(());
    }
    let root = dir.parent().unwrap_or(dir);
    let zip_path = root.join(format!("{marker}.zip"));
    download(asset, &zip_path, &|d, t| emit(app, task, "moteur", d, t))?;
    extract(&zip_path, dir, marker)
}

/// Décompresse les .exe et .dll d'une archive à plat dans `dir`.
fn extract(zip_path: &Path, dir: &Path, marker: &str) -> Result<(), String> {
    let _ = std::fs::remove_dir_all(dir);
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let file = std::fs::File::open(&zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        // On ne garde que le nom du fichier (les archives ont parfois un dossier « Release/ »)
        let Some(name) = entry.enclosed_name().and_then(|p| p.file_name().map(|n| n.to_owned())) else { continue };
        let lower = name.to_string_lossy().to_lowercase();
        if !(lower.ends_with(".exe") || lower.ends_with(".dll")) {
            continue;
        }
        let mut out = std::fs::File::create(dir.join(&name)).map_err(|e| e.to_string())?;
        std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
    }
    let _ = std::fs::remove_file(zip_path);
    // Les archives sont celles de Windows
    if !dir.join(format!("{marker}.exe")).exists() {
        return Err("le moteur téléchargé est incomplet".into());
    }
    Ok(())
}

#[derive(Serialize)]
pub struct AiStatus {
    llm: Option<String>,
    speech: Option<String>,
    llm_engine: bool,
    speech_engine: bool,
    running: bool,
    folder: String,
}

#[tauri::command]
pub fn ai_status(app: AppHandle, state: tauri::State<'_, AiState>) -> Result<AiStatus, String> {
    let dir = root(&app)?;
    let has = |role: &str| {
        ALL_MODELS.iter().find(|id| {
            let (r, file, _) = model(id).unwrap();
            r == role && dir.join("modeles").join(file).exists()
        }).map(|id| id.to_string())
    };
    Ok(AiStatus {
        llm: has("llm"),
        speech: has("speech"),
        llm_engine: dir.join("llama").join(exe("llama-server")).exists(),
        speech_engine: dir.join("whisper").join(exe("whisper-cli")).exists(),
        running: state.server.lock().map(|s| s.is_some()).unwrap_or(false),
        folder: dir.display().to_string(),
    })
}

/// Installe (ou remplace) le modèle choisi, avec son moteur s'il manque.
#[tauri::command]
pub async fn ai_install(app: AppHandle, id: String) -> Result<(), String> {
    let (role, file, asset) = model(&id).ok_or("modèle inconnu")?;
    CANCEL.store(false, Ordering::Relaxed);
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let dir = root(&app2)?;
        if role == "llm" {
            install_engine(&app2, role, &LLAMA_ENGINE, &dir.join("llama"), "llama-server")?;
        } else {
            install_engine(&app2, role, &WHISPER_ENGINE, &dir.join("whisper"), "whisper-cli")?;
        }
        let dest = dir.join("modeles").join(file);
        if !dest.exists() {
            download(&asset, &dest, &|d, t| emit(&app2, role, "modele", d, t))?;
        }
        // Un seul modèle par rôle : on supprime les autres
        for other in ALL_MODELS {
            let (r, f, _) = model(other).unwrap();
            if r == role && f != file {
                let _ = std::fs::remove_file(dir.join("modeles").join(f));
            }
        }
        if role == "llm" {
            stop_server(&app2);
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn ai_cancel() {
    CANCEL.store(true, Ordering::Relaxed);
    STOP.store(true, Ordering::Relaxed);
}

/// Supprime le modèle d'un rôle (« llm » ou « speech ») pour libérer la place.
#[tauri::command]
pub fn ai_remove(app: AppHandle, role: String) -> Result<(), String> {
    if role == "llm" {
        stop_server(&app);
    }
    let dir = root(&app)?;
    for id in ALL_MODELS {
        let (r, f, _) = model(id).unwrap();
        if r == role {
            let _ = std::fs::remove_file(dir.join("modeles").join(f));
        }
    }
    Ok(())
}

pub fn stop_server(app: &AppHandle) {
    if let Some(state) = app.try_state::<AiState>() {
        if let Ok(mut s) = state.server.lock() {
            if let Some(mut srv) = s.take() {
                let _ = srv.child.kill();
                let _ = srv.child.wait();
            }
        }
    }
}

fn free_port() -> Result<u16, String> {
    let l = std::net::TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    Ok(l.local_addr().map_err(|e| e.to_string())?.port())
}

/// Démarre le moteur d'IA si besoin et renvoie son port.
fn ensure_server(app: &AppHandle, state: &AiState) -> Result<u16, String> {
    let dir = root(app)?;
    let server = dir.join("llama").join(exe("llama-server"));
    let model = ALL_MODELS.iter().filter_map(|id| model(id)).find(|(r, f, _)| *r == "llm" && dir.join("modeles").join(f).exists())
        .map(|(_, f, _)| dir.join("modeles").join(f))
        .ok_or("l'IA incluse n'est pas installée")?;
    if !server.exists() {
        return Err("le moteur d'IA n'est pas installé".into());
    }
    {
        let mut guard = state.server.lock().map_err(|e| e.to_string())?;
        if let Some(srv) = guard.as_mut() {
            let alive = srv.child.try_wait().map(|s| s.is_none()).unwrap_or(false);
            if alive && srv.model == model {
                return Ok(srv.port);
            }
            let _ = srv.child.kill();
            let _ = srv.child.wait();
            *guard = None;
        }
        let port = free_port()?;
        let mut cmd = Command::new(&server);
        cmd.current_dir(server.parent().unwrap())
            .args(["-m"]).arg(&model)
            .args(["--host", "127.0.0.1", "--port", &port.to_string()])
            .args(["-c", "8192", "-np", "1", "-t", &threads().to_string()])
            .args(["--no-webui", "-rea", "off"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        let child = hidden(&mut cmd).spawn().map_err(|e| format!("le moteur d'IA ne démarre pas : {e}"))?;
        *guard = Some(Server { child, port, model });
    }
    // Attente du chargement du modèle (quelques secondes à une minute sur un PC lent)
    let port = state.server.lock().unwrap().as_ref().unwrap().port;
    let agent = ureq::AgentBuilder::new().timeout(Duration::from_secs(2)).build();
    let start = Instant::now();
    loop {
        if let Ok(r) = agent.get(&format!("http://127.0.0.1:{port}/health")).call() {
            if r.status() == 200 {
                return Ok(port);
            }
        }
        let dead = state.server.lock().unwrap().as_mut().map(|s| s.child.try_wait().map(|x| x.is_some()).unwrap_or(true)).unwrap_or(true);
        if dead {
            stop_server(app);
            return Err("le moteur d'IA s'est arrêté au démarrage (mémoire insuffisante ?)".into());
        }
        if start.elapsed() > Duration::from_secs(180) {
            stop_server(app);
            return Err("le moteur d'IA met trop de temps à démarrer".into());
        }
        std::thread::sleep(Duration::from_millis(400));
    }
}

#[derive(Serialize, Clone)]
struct Token {
    id: String,
    text: String,
}

/// Fait écrire l'IA incluse. Le texte arrive au fil de l'eau (événement « ai-token »)
/// et la réponse complète est renvoyée à la fin.
#[tauri::command]
pub async fn ai_generate(app: AppHandle, id: String, system: String, prompt: String, max_tokens: Option<u32>) -> Result<String, String> {
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<String, String> {
        let state = app2.state::<AiState>();
        let _busy = state.busy.lock().map_err(|e| e.to_string())?;
        STOP.store(false, Ordering::Relaxed);
        emit(&app2, "generate", "demarrage", 0, 1);
        let port = ensure_server(&app2, &state)?;
        *state.last_used.lock().unwrap() = Some(Instant::now());
        emit(&app2, "generate", "ecriture", 0, 1);
        let body = serde_json::json!({
            "messages": [{ "role": "system", "content": system }, { "role": "user", "content": prompt }],
            "stream": true,
            "temperature": 0.3,
            "max_tokens": max_tokens.unwrap_or(1500),
            "chat_template_kwargs": { "enable_thinking": false }
        });
        let resp = ureq::AgentBuilder::new()
            .timeout_read(Duration::from_secs(300))
            .build()
            .post(&format!("http://127.0.0.1:{port}/v1/chat/completions"))
            .send_json(body)
            .map_err(|e| format!("l'IA n'a pas répondu : {e}"))?;
        let mut full = String::new();
        for line in BufReader::new(resp.into_reader()).lines() {
            if STOP.load(Ordering::Relaxed) {
                break;
            }
            let line = line.map_err(|e| e.to_string())?;
            let Some(data) = line.strip_prefix("data: ") else { continue };
            if data.trim() == "[DONE]" {
                break;
            }
            let Ok(v) = serde_json::from_str::<serde_json::Value>(data) else { continue };
            if let Some(t) = v["choices"][0]["delta"]["content"].as_str() {
                full.push_str(t);
                let _ = app2.emit("ai-token", Token { id: id.clone(), text: t.to_string() });
            }
        }
        *state.last_used.lock().unwrap() = Some(Instant::now());
        // Au cas où le modèle écrirait quand même sa réflexion
        if let Some(end) = full.find("</think>") {
            full = full[end + 8..].to_string();
        }
        Ok(full.trim().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
pub struct Segment {
    t: f64,
    text: String,
}

/// Transcrit un enregistrement (WAV 16 kHz mono, préparé par l'interface) sur l'ordinateur.
#[tauri::command]
pub async fn ai_transcribe(app: AppHandle, request: Request<'_>) -> Result<Vec<Segment>, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("enregistrement manquant".into());
    };
    let lang = request.headers().get("lang").and_then(|v| v.to_str().ok()).unwrap_or("fr").to_string();
    let lang: String = lang.chars().filter(|c| c.is_ascii_alphabetic()).take(5).collect();
    let data = data.clone();
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<Segment>, String> {
        let dir = root(&app2)?;
        let cli = dir.join("whisper").join(exe("whisper-cli"));
        let model = ALL_MODELS.iter().filter_map(|id| model(id)).find(|(r, f, _)| *r == "speech" && dir.join("modeles").join(f).exists())
            .map(|(_, f, _)| dir.join("modeles").join(f))
            .ok_or("la transcription n'est pas installée")?;
        if !cli.exists() {
            return Err("le moteur de transcription n'est pas installé".into());
        }
        STOP.store(false, Ordering::Relaxed);
        let tmp = dir.join("tmp");
        std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
        let wav = tmp.join("audio.wav");
        let out = tmp.join("audio");
        std::fs::write(&wav, &data).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(tmp.join("audio.json"));
        let mut cmd = Command::new(&cli);
        cmd.current_dir(cli.parent().unwrap())
            .arg("-m").arg(&model)
            .arg("-f").arg(&wav)
            .args(["-l", if lang.is_empty() { "fr" } else { &lang }, "-t", &threads().to_string(), "-oj", "-pp"])
            .arg("-of").arg(&out)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        let mut child = hidden(&mut cmd).spawn().map_err(|e| format!("la transcription ne démarre pas : {e}"))?;
        emit(&app2, "transcribe", "transcription", 0, 100);
        if let Some(err) = child.stderr.take() {
            for line in BufReader::new(err).lines().map_while(Result::ok) {
                if STOP.load(Ordering::Relaxed) {
                    let _ = child.kill();
                    break;
                }
                if let Some(p) = line.split("progress =").nth(1) {
                    if let Ok(n) = p.trim().trim_end_matches('%').trim().parse::<u64>() {
                        emit(&app2, "transcribe", "transcription", n, 100);
                    }
                }
            }
        }
        let status = child.wait().map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&wav);
        if STOP.load(Ordering::Relaxed) {
            return Err("annulé".into());
        }
        let json = std::fs::read_to_string(tmp.join("audio.json")).map_err(|_| {
            if status.success() { "la transcription n'a rien produit".to_string() } else { "la transcription a échoué (mémoire insuffisante ?)".to_string() }
        })?;
        let _ = std::fs::remove_file(tmp.join("audio.json"));
        let v: serde_json::Value = serde_json::from_str(&json).map_err(|e| e.to_string())?;
        let segs = v["transcription"].as_array().cloned().unwrap_or_default().iter().filter_map(|s| {
            let text = s["text"].as_str()?.trim().to_string();
            if text.is_empty() { return None; }
            Some(Segment { t: s["offsets"]["from"].as_f64().unwrap_or(0.0) / 1000.0, text })
        }).collect();
        Ok(segs)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Arrête le moteur d'IA après 10 minutes sans utilisation, pour rendre la mémoire.
pub fn start_idle_watch(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(30));
        let state = app.state::<AiState>();
        let idle = state.last_used.lock().map(|l| l.map(|t| t.elapsed() > Duration::from_secs(600)).unwrap_or(false)).unwrap_or(false);
        let running = state.server.lock().map(|s| s.is_some()).unwrap_or(false);
        if idle && running {
            if let Ok(_b) = state.busy.try_lock() {
                stop_server(&app);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Archive du moteur de transcription servie en local (copie du vrai fichier) :
    /// vérifie la progression, l'empreinte et la décompression.
    #[test]
    #[ignore]
    fn download_and_extract_whisper_engine() {
        let dir = std::env::temp_dir().join("hr-ai-test");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let local = Asset { url: "http://127.0.0.1:8790/w.zip", sha256: WHISPER_ENGINE.sha256, size: WHISPER_ENGINE.size };
        let zip = dir.join("w.zip");
        let calls = std::cell::Cell::new(0);
        download(&local, &zip, &|_, _| calls.set(calls.get() + 1)).unwrap();
        assert!(calls.get() > 10);
        extract(&zip, &dir.join("whisper"), "whisper-cli").unwrap();
        assert!(dir.join("whisper").join("whisper-cli.exe").exists());
        assert!(dir.join("whisper").join("whisper.dll").exists());
        assert!(!dir.join("whisper").join("Release").exists());
        // Mauvaise empreinte : refusé et rien n'est gardé
        let bad = Asset { url: local.url, sha256: "00", size: local.size };
        assert!(download(&bad, &dir.join("x.zip"), &|_, _| {}).is_err());
        assert!(!dir.join("x.zip").exists() && !dir.join("x.part").exists());
    }
}
