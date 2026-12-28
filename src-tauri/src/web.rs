//! Lecture de pages publiques (flux RSS/Atom, pages d'articles) pour les Actualités RH.
//! Seulement des adresses http(s) publiques, en lecture, avec une taille et un délai limités.
use std::io::Read;
use std::time::Duration;

#[derive(serde::Serialize)]
pub struct Fetched {
    pub status: u16,
    pub url: String,
    pub content_type: String,
    pub body: String,
}

fn is_public_http(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://")) {
        return false;
    }
    let rest = lower.splitn(2, "://").nth(1).unwrap_or("");
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    let host = host.rsplit('@').next().unwrap_or(host);
    let host = host.split(':').next().unwrap_or(host);
    !(host.is_empty()
        || host == "localhost"
        || host.ends_with(".local")
        || host.starts_with("127.")
        || host.starts_with("10.")
        || host.starts_with("192.168.")
        || host.starts_with("169.254.")
        || host.starts_with('[')
        || (host.starts_with("172.") && host.split('.').nth(1).and_then(|n| n.parse::<u8>().ok()).map_or(false, |n| (16..=31).contains(&n))))
}

/// Télécharge une page publique (2 Mo max) et la rend en texte.
#[tauri::command]
pub async fn fetch_public(url: String) -> Result<Fetched, String> {
    if !is_public_http(&url) {
        return Err("adresse refusée".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq::AgentBuilder::new()
            .timeout(Duration::from_secs(20))
            .redirects(5)
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) HRUltimate/0.7 (+https://github.com/Minksou/HR-Ultimate)")
            .build();
        let resp = match agent
            .get(&url)
            .set("Accept", "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/html;q=0.8, */*;q=0.5")
            .set("Accept-Language", "fr-FR,fr;q=0.9")
            .call()
        {
            Ok(r) => r,
            Err(ureq::Error::Status(_, r)) => r,
            Err(e) => return Err(e.to_string()),
        };
        let status = resp.status();
        let final_url = resp.get_url().to_string();
        if !is_public_http(&final_url) {
            return Err("redirection refusée".into());
        }
        let content_type = resp.header("content-type").unwrap_or("").to_string();
        let mut buf = Vec::new();
        resp.into_reader().take(2 * 1024 * 1024).read_to_end(&mut buf).map_err(|e| e.to_string())?;
        // Encodage : UTF-8 le plus souvent ; sinon ISO-8859-1 (vieux flux)
        let body = match String::from_utf8(buf) {
            Ok(s) => s,
            Err(e) => e.into_bytes().iter().map(|&b| b as char).collect(),
        };
        Ok(Fetched { status, url: final_url, content_type, body })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Ouvre une page web publique (http/https) dans le navigateur de l'ordinateur.
#[tauri::command]
pub fn open_web(url: String) -> Result<(), String> {
    if !is_public_http(&url) || url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("seuls les liens web publics sont acceptés".into());
    }
    tauri_plugin_opener::open_url(&url, None::<&str>).map_err(|e| e.to_string())
}
