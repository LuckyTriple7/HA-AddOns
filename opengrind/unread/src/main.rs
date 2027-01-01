//! Fragt einmal den Stand der ungelesenen Nachrichten ab und schreibt ihn im
//! Format von /api/last-received für das MessengerPortal.
//!
//! Aufruf: unread <credentials-Ordner> <Zieldatei> [Taps seit, Unix-Millisekunden]
//!
//! Die Anmeldung wird nur gelesen, nie geschrieben: sie gehört Open Grind.

use std::{env, error::Error, fs, path::Path};

use grindr::{GrindrClient, Method, Session};
use serde_json::{json, Value};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

const MAX_PAGES: u32 = 5;

async fn fetch(client: &GrindrClient, method: Method, path: &str) -> Result<Value> {
    let answer = client.request(method, path).send().await?;
    if !(200..300).contains(&answer.status) {
        return Err(format!("{path}: HTTP {}", answer.status).into());
    }
    Ok(serde_json::from_slice(&answer.body)?)
}

fn unread_of(conversation: &Value) -> u64 {
    if conversation["muted"].as_bool() == Some(true) {
        return 0;
    }
    conversation["unreadCount"].as_u64().unwrap_or(0)
}

fn summary(conversations: &[Value], taps: Option<usize>) -> Value {
    let at = |c: &&Value| c["lastActivityTimestamp"].as_i64().unwrap_or(0);
    let unread: u64 = conversations.iter().map(unread_of).sum();
    let latest = conversations.iter().filter(|c| unread_of(c) > 0).max_by_key(at)
        .or_else(|| conversations.iter().max_by_key(at));
    let mut out = json!({ "unread": unread });
    if let Some(c) = latest {
        out["timestamp"] = c["lastActivityTimestamp"].clone();
        out["chatId"] = c["conversationId"].clone();
        out["contact"] = json!(c["name"].as_str().unwrap_or_default());
    }
    if let Some(taps) = taps {
        out["taps"] = json!(taps);
    }
    out
}

fn new_taps(answer: &Value, since: i64) -> usize {
    answer["profiles"].as_array().into_iter().flatten()
        .filter(|tap| tap["timestamp"].as_i64().is_some_and(|at| at > since))
        .count()
}

#[tokio::main]
async fn main() -> Result<()> {
    let args: Vec<String> = env::args().collect();
    let (dir, target) = match &args[1..] {
        [dir, target, ..] => (Path::new(dir), Path::new(target)),
        _ => return Err("Aufruf: unread <credentials> <ziel> [taps-seit-ms]".into()),
    };
    let taps_since: Option<i64> = args.get(3).map(|s| s.parse()).transpose()?;

    if !dir.join("session").exists() {
        // Nicht angemeldet: kein alter Stand soll stehen bleiben
        let _ = fs::remove_file(target);
        return Ok(());
    }
    let credentials = rmp_serde::from_slice(&fs::read(dir.join("session"))?)?;
    let device = rmp_serde::from_slice(&fs::read(dir.join("device-info"))?)?;
    let client = GrindrClient::new(device, Some(Session { credentials, token: None }))?;

    let mut conversations = Vec::new();
    for page in 1..=MAX_PAGES {
        let answer = fetch(&client, Method::POST, &format!("/v4/inbox?page={page}")).await?;
        let entries = answer["entries"].as_array().ok_or("Postfach: unerwartete Antwort")?;
        let found: Vec<Value> = entries.iter().map(|e| e["data"].clone())
            .filter(|c| c["conversationId"].is_string()).collect();
        // shortcut: nach einer Seite ohne Ungelesenes ist Schluss; ältere
        // ungelesene Chats dahinter fehlen dann, bei Bedarf alle Seiten lesen
        let any_unread = found.iter().any(|c| unread_of(c) > 0);
        conversations.extend(found);
        if !any_unread || !answer["nextPage"].is_number() {
            break;
        }
    }
    let taps = match taps_since {
        // Grindr zeigt das Konto nach diesem Aufruf 10 Minuten als online an
        Some(since) => Some(new_taps(&fetch(&client, Method::GET, "/v2/taps/received").await?, since)),
        None => None,
    };

    let draft = target.with_extension("tmp");
    fs::write(&draft, summary(&conversations, taps).to_string())?;
    fs::rename(&draft, target)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_unread_without_muted_and_names_the_newest_unread() {
        let inbox = [
            json!({"conversationId": "1", "name": "Gelesen", "lastActivityTimestamp": 900, "unreadCount": 0}),
            json!({"conversationId": "2", "name": "Neu", "lastActivityTimestamp": 800, "unreadCount": 2}),
            json!({"conversationId": "3", "name": "Alt", "lastActivityTimestamp": 100, "unreadCount": 1}),
            json!({"conversationId": "4", "name": "Stumm", "lastActivityTimestamp": 950, "unreadCount": 7, "muted": true}),
        ];
        assert_eq!(
            summary(&inbox, Some(4)),
            json!({"unread": 3, "timestamp": 800, "chatId": "2", "contact": "Neu", "taps": 4})
        );
        assert_eq!(summary(&[], None), json!({"unread": 0}));
    }

    #[test]
    fn counts_only_taps_after_the_last_visit() {
        let answer = json!({"profiles": [{"timestamp": 10}, {"timestamp": 20}, {"timestamp": null}]});
        assert_eq!(new_taps(&answer, 10), 1);
        assert_eq!(new_taps(&json!({}), 0), 0);
    }
}
