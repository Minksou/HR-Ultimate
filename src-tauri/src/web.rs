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
        || host.ends_with(".localhost")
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

/// Un programme installé sait-il ouvrir les liens « scheme:// » ?
#[cfg(windows)]
fn has_app_for(scheme: &str) -> bool {
    #[link(name = "shlwapi")]
    extern "system" {
        fn AssocQueryStringW(flags: u32, what: i32, assoc: *const u16, extra: *const u16, out: *mut u16, len: *mut u32) -> i32;
    }
    const IS_PROTOCOL: u32 = 0x1000;
    const FRIENDLY_APP_NAME: i32 = 4;
    let name: Vec<u16> = scheme.encode_utf16().chain([0]).collect();
    let mut out = [0u16; 512];
    let mut len = out.len() as u32;
    // SAFETY : chaîne terminée par zéro, tampon et taille valides pendant tout l'appel.
    let hr = unsafe { AssocQueryStringW(IS_PROTOCOL, FRIENDLY_APP_NAME, name.as_ptr(), std::ptr::null(), out.as_mut_ptr(), &mut len) };
    hr == 0 && out[0] != 0
}
#[cfg(not(windows))]
fn has_app_for(_scheme: &str) -> bool {
    false
}

fn scheme_of(provider: &str) -> Result<&'static str, String> {
    match provider {
        "claude" => Ok("claude"),
        // L'application ChatGPT garde le nom de lien « codex:// » (documentation OpenAI)
        "chatgpt" => Ok("codex"),
        _ => Err("assistant inconnu".into()),
    }
}

fn assistant_link(provider: &str, text: &str) -> Result<String, String> {
    let q: String = text.bytes().map(|b| match b {
        b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
        _ => format!("%{b:02X}"),
    }).collect();
    Ok(match scheme_of(provider)? {
        "claude" => format!("claude://claude.ai/new?q={q}"),
        _ => format!("codex://new?prompt={q}"),
    })
}

/// L'application Claude ou ChatGPT est-elle installée sur ce PC ?
#[tauri::command]
pub fn assistant_installed(provider: String) -> Result<bool, String> {
    Ok(has_app_for(scheme_of(&provider)?))
}

/// Ouvre l'application Claude ou ChatGPT, message prérempli (rien n'est envoyé tout seul).
/// Renvoie faux si l'application n'est pas installée.
#[tauri::command]
pub fn open_assistant(provider: String, text: String) -> Result<bool, String> {
    if !has_app_for(scheme_of(&provider)?) {
        return Ok(false);
    }
    let url = assistant_link(&provider, &text)?;
    if url.len() > 2048 {
        return Err("texte trop long pour un lien".into());
    }
    tauri_plugin_opener::open_url(&url, None::<&str>).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod assistant_tests {
    use super::*;

    #[test]
    fn app_pages_never_open_in_the_browser() {
        assert!(!is_public_http("http://tauri.localhost/#/c/rh"));
        assert!(is_public_http("https://www.service-public.gouv.fr/x"));
    }

    #[test]
    fn links_are_encoded() {
        assert_eq!(assistant_link("claude", "Été & co").unwrap(), "claude://claude.ai/new?q=%C3%89t%C3%A9%20%26%20co");
        assert_eq!(assistant_link("chatgpt", "a\nb\"").unwrap(), "codex://new?prompt=a%0Ab%22");
        assert!(assistant_link("autre", "x").is_err());
    }
}
