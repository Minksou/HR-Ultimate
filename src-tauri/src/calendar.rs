//! Lecture de l'agenda Google ou Outlook, en lecture seule.
//!
//! Tout se passe entre cet ordinateur et Google / Microsoft : pas de serveur
//! intermédiaire. La connexion suit le parcours recommandé pour les logiciels
//! de bureau (OAuth 2 avec PKCE et redirection vers 127.0.0.1). La clé de
//! renouvellement est rangée dans le coffre de mots de passe de Windows
//! (Gestionnaire d'identification) ; les autres données ne sont jamais écrites.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::State;

/// Identifiants de l'application chez Google et Microsoft, fournis au moment
/// de la compilation (variables du dépôt GitHub). Ils ne sont pas secrets au
/// sens strict : un logiciel installé ne peut pas garder de secret, c'est
/// PKCE qui protège la connexion.
const GOOGLE_CLIENT_ID: Option<&str> = option_env!("GOOGLE_CLIENT_ID");
const GOOGLE_CLIENT_SECRET: Option<&str> = option_env!("GOOGLE_CLIENT_SECRET");
const MS_CLIENT_ID: Option<&str> = option_env!("MS_CLIENT_ID");

const GOOGLE_SCOPES: &str = "openid email https://www.googleapis.com/auth/calendar.readonly";
const MS_SCOPES: &str = "offline_access User.Read Calendars.Read";

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
enum Provider {
    Google,
    Outlook,
}

impl Provider {
    fn parse(s: &str) -> Result<Self, String> {
        match s {
            "google" => Ok(Self::Google),
            "outlook" => Ok(Self::Outlook),
            _ => Err("fournisseur inconnu".into()),
        }
    }
    fn key(self) -> &'static str {
        match self {
            Self::Google => "google",
            Self::Outlook => "outlook",
        }
    }
    fn client_id(self) -> Option<&'static str> {
        match self {
            Self::Google => GOOGLE_CLIENT_ID,
            Self::Outlook => MS_CLIENT_ID,
        }
        .filter(|s| !s.trim().is_empty())
    }
    fn token_url(self) -> &'static str {
        match self {
            Self::Google => "https://oauth2.googleapis.com/token",
            Self::Outlook => "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        }
    }
}

/// Jeton d'accès en mémoire (jamais écrit sur le disque).
struct Access {
    token: String,
    until: Instant,
}

#[derive(Default)]
pub struct CalendarState(Mutex<HashMap<Provider, Access>>);

#[derive(Serialize)]
pub struct ProviderStatus {
    provider: &'static str,
    /// L'application a été compilée avec un identifiant pour ce fournisseur.
    available: bool,
    connected: bool,
    account: Option<String>,
}

#[derive(Serialize)]
pub struct Event {
    id: String,
    provider: &'static str,
    title: String,
    /// Date ISO (« 2027-01-05 ») pour la journée entière, sinon date-heure UTC.
    start: String,
    end: String,
    all_day: bool,
    location: Option<String>,
}

// ───────────── Coffre (Gestionnaire d'identification Windows) ─────────────

const SERVICE: &str = "HR Ultimate – agenda";

fn vault_get(p: Provider) -> Option<HashMap<String, String>> {
    let entry = keyring::Entry::new(SERVICE, p.key()).ok()?;
    let raw = entry.get_password().ok()?;
    serde_json::from_str(&raw).ok()
}

fn vault_set(p: Provider, data: &HashMap<String, String>) -> Result<(), String> {
    let entry = keyring::Entry::new(SERVICE, p.key()).map_err(|e| e.to_string())?;
    entry
        .set_password(&serde_json::to_string(data).unwrap())
        .map_err(|e| format!("impossible d'enregistrer la connexion : {e}"))
}

fn vault_clear(p: Provider) {
    if let Ok(entry) = keyring::Entry::new(SERVICE, p.key()) {
        let _ = entry.delete_credential();
    }
}

// ───────────── Outils ─────────────

fn random_token(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    getrandom::getrandom(&mut buf).expect("générateur aléatoire indisponible");
    URL_SAFE_NO_PAD.encode(buf)
}

fn encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn decode(s: &str) -> String {
    let s = s.replace('+', " ");
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(b);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new().timeout(Duration::from_secs(20)).build()
}

fn post_form(url: &str, form: &[(&str, &str)]) -> Result<Value, String> {
    match agent().post(url).send_form(form) {
        Ok(r) => r.into_json().map_err(|e| e.to_string()),
        Err(ureq::Error::Status(code, r)) => {
            let body = r.into_string().unwrap_or_default();
            Err(format!("refus du service ({code}) : {body}"))
        }
        Err(e) => Err(format!("pas de connexion internet ? {e}")),
    }
}

fn get_json(url: &str, token: &str, extra: Option<(&str, &str)>) -> Result<Value, String> {
    let mut req = agent().get(url).set("Authorization", &format!("Bearer {token}"));
    if let Some((k, v)) = extra {
        req = req.set(k, v);
    }
    match req.call() {
        Ok(r) => r.into_json().map_err(|e| e.to_string()),
        Err(ureq::Error::Status(401, _)) => Err("401".into()),
        Err(ureq::Error::Status(code, r)) => Err(format!("refus du service ({code}) : {}", r.into_string().unwrap_or_default())),
        Err(e) => Err(format!("pas de connexion internet ? {e}")),
    }
}

/// Attend le retour du navigateur sur http://127.0.0.1:<port>/ et renvoie les paramètres.
fn wait_for_redirect(listener: TcpListener, deadline: Instant) -> Result<HashMap<String, String>, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    loop {
        if Instant::now() > deadline {
            return Err("délai dépassé : la connexion n'a pas été terminée dans le navigateur".into());
        }
        match listener.accept() {
            Ok((mut stream, _)) => {
                stream.set_nonblocking(false).ok();
                stream.set_read_timeout(Some(Duration::from_secs(5))).ok();
                let mut line = String::new();
                BufReader::new(&stream).read_line(&mut line).ok();
                // « GET /?code=…&state=… HTTP/1.1 »
                let path = line.split_whitespace().nth(1).unwrap_or("/");
                let query = path.split_once('?').map(|(_, q)| q).unwrap_or("");
                let params: HashMap<String, String> = query
                    .split('&')
                    .filter_map(|kv| kv.split_once('='))
                    .map(|(k, v)| (decode(k), decode(v)))
                    .collect();
                if params.is_empty() {
                    // favicon ou autre requête : on ignore
                    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n");
                    continue;
                }
                let ok = params.contains_key("code");
                let msg = if ok {
                    "Connexion réussie. Vous pouvez fermer cet onglet et revenir dans HR Ultimate."
                } else {
                    "La connexion a été annulée. Vous pouvez fermer cet onglet."
                };
                let html = format!(
                    "<!doctype html><meta charset=utf-8><title>HR Ultimate</title><body style=\"font-family:system-ui;background:#f7f5f0;color:#2a2723;display:grid;place-items:center;height:100vh;margin:0\"><p style=\"font-size:1.2rem\">{msg}</p></body>"
                );
                let _ = write!(
                    stream,
                    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    html.len(),
                    html
                );
                return Ok(params);
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(150)),
            Err(e) => return Err(e.to_string()),
        }
    }
}

fn account_name(p: Provider, token: &str, id_token: Option<&str>) -> Option<String> {
    match p {
        Provider::Google => {
            // L'adresse est dans le jeton d'identité (déjà vérifié par Google via HTTPS)
            let payload = id_token?.split('.').nth(1)?;
            let json: Value = serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload).ok()?).ok()?;
            json["email"].as_str().map(str::to_string)
        }
        Provider::Outlook => {
            let me = get_json("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", token, None).ok()?;
            me["mail"].as_str().or(me["userPrincipalName"].as_str()).map(str::to_string)
        }
    }
}

fn connect_blocking(app: tauri::AppHandle, p: Provider) -> Result<(String, Option<String>, u64, Option<String>), String> {
    let client_id = p.client_id().ok_or("Cette version n'a pas encore d'identifiant de connexion pour ce service.")?;
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect = match p {
        // Microsoft accepte « localhost » avec n'importe quel port pour les applis de bureau
        Provider::Outlook => format!("http://localhost:{port}"),
        Provider::Google => format!("http://127.0.0.1:{port}"),
    };
    let verifier = random_token(48);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let state = random_token(24);
    let url = match p {
        Provider::Google => format!(
            "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope={}&code_challenge={}&code_challenge_method=S256&state={}&access_type=offline&prompt=consent",
            encode(client_id), encode(&redirect), encode(GOOGLE_SCOPES), challenge, state
        ),
        Provider::Outlook => format!(
            "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id={}&redirect_uri={}&response_type=code&response_mode=query&scope={}&code_challenge={}&code_challenge_method=S256&state={}&prompt=select_account",
            encode(client_id), encode(&redirect), encode(MS_SCOPES), challenge, state
        ),
    };
    let _ = app; // la fenêtre reste au premier plan ; le navigateur s'ouvre à côté
    tauri_plugin_opener::open_url(&url, None::<&str>).map_err(|e| format!("impossible d'ouvrir le navigateur : {e}"))?;

    let params = wait_for_redirect(listener, Instant::now() + Duration::from_secs(300))?;
    if params.get("state") != Some(&state) {
        return Err("réponse inattendue (state) : connexion refusée par sécurité".into());
    }
    let code = params.get("code").ok_or_else(|| {
        params.get("error_description").or(params.get("error")).cloned().unwrap_or_else(|| "connexion annulée".into())
    })?;

    let mut form = vec![
        ("client_id", client_id),
        ("grant_type", "authorization_code"),
        ("code", code.as_str()),
        ("redirect_uri", redirect.as_str()),
        ("code_verifier", verifier.as_str()),
    ];
    if p == Provider::Google {
        if let Some(secret) = GOOGLE_CLIENT_SECRET {
            form.push(("client_secret", secret));
        }
    } else {
        form.push(("scope", MS_SCOPES));
    }
    let tok = post_form(p.token_url(), &form)?;
    let access = tok["access_token"].as_str().ok_or("jeton manquant")?.to_string();
    let refresh = tok["refresh_token"].as_str().map(str::to_string);
    let expires = tok["expires_in"].as_u64().unwrap_or(3000);
    let account = account_name(p, &access, tok["id_token"].as_str());
    Ok((access, refresh, expires, account))
}

#[tauri::command]
pub async fn calendar_connect(app: tauri::AppHandle, provider: String, state: State<'_, CalendarState>) -> Result<ProviderStatus, String> {
    let p = Provider::parse(&provider)?;
    let (access, refresh, expires, account) = tauri::async_runtime::spawn_blocking(move || connect_blocking(app, p))
        .await
        .map_err(|e| e.to_string())??;
    let mut data = HashMap::new();
    if let Some(r) = refresh {
        data.insert("refresh".to_string(), r);
    }
    if let Some(a) = &account {
        data.insert("account".to_string(), a.clone());
    }
    vault_set(p, &data)?;
    state.0.lock().unwrap().insert(p, Access { token: access, until: Instant::now() + Duration::from_secs(expires.saturating_sub(60)) });
    Ok(ProviderStatus { provider: p.key(), available: true, connected: true, account })
}

#[tauri::command]
pub fn calendar_status() -> Vec<ProviderStatus> {
    [Provider::Google, Provider::Outlook]
        .into_iter()
        .map(|p| {
            let saved = vault_get(p);
            ProviderStatus {
                provider: p.key(),
                available: p.client_id().is_some(),
                connected: saved.as_ref().is_some_and(|d| d.contains_key("refresh")),
                account: saved.and_then(|d| d.get("account").cloned()),
            }
        })
        .collect()
}

#[tauri::command]
pub fn calendar_disconnect(provider: String, state: State<'_, CalendarState>) -> Result<(), String> {
    let p = Provider::parse(&provider)?;
    vault_clear(p);
    state.0.lock().unwrap().remove(&p);
    Ok(())
}

/// Jeton d'accès valable : celui en mémoire, ou un nouveau obtenu avec la clé du coffre.
fn access_token(p: Provider, state: &CalendarState) -> Result<String, String> {
    if let Some(a) = state.0.lock().unwrap().get(&p) {
        if a.until > Instant::now() {
            return Ok(a.token.clone());
        }
    }
    let client_id = p.client_id().ok_or("identifiant manquant")?;
    let mut saved = vault_get(p).ok_or("non connecté")?;
    let refresh = saved.get("refresh").cloned().ok_or("non connecté")?;
    let mut form = vec![("client_id", client_id), ("grant_type", "refresh_token"), ("refresh_token", refresh.as_str())];
    if p == Provider::Google {
        if let Some(secret) = GOOGLE_CLIENT_SECRET {
            form.push(("client_secret", secret));
        }
    } else {
        form.push(("scope", MS_SCOPES));
    }
    let tok = post_form(p.token_url(), &form).map_err(|e| format!("reconnexion nécessaire : {e}"))?;
    let access = tok["access_token"].as_str().ok_or("jeton manquant")?.to_string();
    // Microsoft renvoie une nouvelle clé de renouvellement à chaque fois
    if let Some(r) = tok["refresh_token"].as_str() {
        if r != refresh {
            saved.insert("refresh".into(), r.to_string());
            let _ = vault_set(p, &saved);
        }
    }
    let expires = tok["expires_in"].as_u64().unwrap_or(3000);
    state.0.lock().unwrap().insert(p, Access { token: access.clone(), until: Instant::now() + Duration::from_secs(expires.saturating_sub(60)) });
    Ok(access)
}

fn fetch_events(p: Provider, token: &str, from: &str, to: &str) -> Result<Vec<Event>, String> {
    let mut out = Vec::new();
    match p {
        Provider::Google => {
            let url = format!(
                "https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=500&timeMin={}&timeMax={}",
                encode(from), encode(to)
            );
            let json = get_json(&url, token, None)?;
            for e in json["items"].as_array().cloned().unwrap_or_default() {
                if e["status"] == "cancelled" {
                    continue;
                }
                let all_day = e["start"]["date"].is_string();
                let pick = |k: &str| e[k]["dateTime"].as_str().or(e[k]["date"].as_str()).unwrap_or("").to_string();
                out.push(Event {
                    id: e["id"].as_str().unwrap_or("").to_string(),
                    provider: "google",
                    title: e["summary"].as_str().unwrap_or("(sans titre)").to_string(),
                    start: pick("start"),
                    end: pick("end"),
                    all_day,
                    location: e["location"].as_str().map(str::to_string),
                });
            }
        }
        Provider::Outlook => {
            let mut url = Some(format!(
                "https://graph.microsoft.com/v1.0/me/calendarView?startDateTime={}&endDateTime={}&$top=250&$select=id,subject,start,end,isAllDay,location,isCancelled&$orderby=start/dateTime",
                encode(from), encode(to)
            ));
            let mut pages = 0;
            while let Some(u) = url.take() {
                let json = get_json(&u, token, Some(("Prefer", "outlook.timezone=\"UTC\"")))?;
                for e in json["value"].as_array().cloned().unwrap_or_default() {
                    if e["isCancelled"] == true {
                        continue;
                    }
                    let all_day = e["isAllDay"] == true;
                    let pick = |k: &str| {
                        let s = e[k]["dateTime"].as_str().unwrap_or("");
                        if all_day {
                            s.get(..10).unwrap_or(s).to_string()
                        } else {
                            // « 2027-01-05T09:00:00.0000000 » en UTC
                            format!("{}Z", s.get(..19).unwrap_or(s))
                        }
                    };
                    out.push(Event {
                        id: e["id"].as_str().unwrap_or("").to_string(),
                        provider: "outlook",
                        title: e["subject"].as_str().unwrap_or("(sans titre)").to_string(),
                        start: pick("start"),
                        end: pick("end"),
                        all_day,
                        location: e["location"]["displayName"].as_str().filter(|s| !s.is_empty()).map(str::to_string),
                    });
                }
                pages += 1;
                url = json["@odata.nextLink"].as_str().filter(|_| pages < 8).map(str::to_string);
            }
        }
    }
    Ok(out)
}

/// Rendez-vous entre deux dates (ISO 8601 UTC), pour un fournisseur connecté.
#[tauri::command]
pub async fn calendar_events(provider: String, from: String, to: String, state: State<'_, CalendarState>) -> Result<Vec<Event>, String> {
    let p = Provider::parse(&provider)?;
    let token = access_token(p, &state)?;
    let (f, t, tk) = (from.clone(), to.clone(), token.clone());
    let first = tauri::async_runtime::spawn_blocking(move || fetch_events(p, &tk, &f, &t)).await.map_err(|e| e.to_string())?;
    match first {
        Err(e) if e == "401" => {
            // Jeton expiré entre-temps : on en redemande un et on réessaie une fois
            state.0.lock().unwrap().remove(&p);
            let token = access_token(p, &state)?;
            tauri::async_runtime::spawn_blocking(move || fetch_events(p, &token, &from, &to))
                .await
                .map_err(|e| e.to_string())?
                .map_err(|e| if e == "401" { "reconnexion nécessaire".into() } else { e })
        }
        other => other,
    }
}
