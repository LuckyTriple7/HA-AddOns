//! Trägt den Standort einer Home-Assistant-Entität in die Einstellungen von
//! Open Grind ein. Nur aufrufen, solange Open Grind nicht läuft.
//!
//! Aufruf: location <preferences.data>, Zustand der Entität als JSON über stdin

use std::{env, error::Error, fs, io, path::Path};

use serde_json::{json, Value};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

/// 12 Zeichen wie encodeGeohash in Open Grind; andere Längen lehnt es ab
fn geohash(lat: f64, lon: f64) -> String {
    const BASE32: &[u8] = b"0123456789bcdefghjkmnpqrstuvwxyz";
    let (mut lat_range, mut lon_range) = ((-90.0, 90.0), (-180.0, 180.0));
    let mut hash = String::new();
    for i in 0..12 {
        let mut index = 0;
        for bit in 0..5 {
            let (range, value) = if (i * 5 + bit) % 2 == 0 { (&mut lon_range, lon) } else { (&mut lat_range, lat) };
            let mid = (range.0 + range.1) / 2.0;
            index *= 2;
            if value >= mid {
                index += 1;
                range.0 = mid;
            } else {
                range.1 = mid;
            }
        }
        hash.push(BASE32[index] as char);
    }
    hash
}

fn with_location(preferences: &[u8], state: &Value) -> Result<Vec<u8>> {
    let at = |key: &str, max: f64| {
        state["attributes"][key].as_f64().filter(|v| v.abs() <= max)
            .ok_or("Die Entität hat gerade keinen Standort")
    };
    let hash = geohash(at("latitude", 90.0)?, at("longitude", 180.0)?);
    let mut preferences: Value = rmp_serde::from_slice(preferences)?;
    // Fehlt das Feld, hat Open Grind sein Format geändert: dann nichts anfassen
    *preferences.get_mut("geohash").ok_or("Einstellungen von Open Grind haben ein unbekanntes Format")? = json!(hash);
    Ok(rmp_serde::to_vec(&preferences)?)
}

fn main() -> Result<()> {
    let path = env::args().nth(1).ok_or("Aufruf: location <preferences.data>")?;
    let state = serde_json::from_reader(io::stdin())?;
    let changed = with_location(&fs::read(&path)?, &state)?;
    let draft = Path::new(&path).with_extension("neu");
    fs::write(&draft, changed)?;
    fs::rename(&draft, &path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn geohash_matches_open_grind() {
        // Werte aus encodeGeohash von Open Grind
        assert_eq!(geohash(57.64911, 10.40744), "u4pruydqqvj8");
        assert_eq!(geohash(-33.8568, 151.2153), "r3gx2ux9ggh1");
        assert_eq!(geohash(90.0, 180.0), "zzzzzzzzzzzz");
        assert_eq!(geohash(-90.0, -180.0), "000000000000");
    }

    #[test]
    fn replaces_only_the_location() {
        let before = json!({"geohash": null, "units": "metric", "stayOnline": false, "gridSearchFilters": {"age": [18, 40.5]}});
        let bytes = rmp_serde::to_vec(&before).unwrap();
        let home = json!({"state": "home", "attributes": {"latitude": 57.64911, "longitude": 10.40744}});
        let after: Value = rmp_serde::from_slice(&with_location(&bytes, &home).unwrap()).unwrap();
        let mut expected = before;
        expected["geohash"] = json!("u4pruydqqvj8");
        assert_eq!(after, expected);

        for bad in [json!({"attributes": {}}), json!({"attributes": {"latitude": 91, "longitude": 1}}), json!({})] {
            assert!(with_location(&bytes, &bad).is_err());
        }
        assert!(with_location(&rmp_serde::to_vec(&json!({"units": "metric"})).unwrap(), &home).is_err());
    }
}
