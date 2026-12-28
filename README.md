# HitDeck Italia — Xbox Web Music Timeline Party (100% Gratis)

Party game musicale da salotto ispirato a **Hitster**, giocabile **subito gratis su Xbox (Microsoft Edge)** e PC senza login né abbonamenti:

- **Live su GitHub Pages:** https://andreavolpini-web.github.io/hitdeck-italia-xbox/
- **Modalità predefinita — Catalogo Italia Gratis (Audio reale 30s · ∞):** pesca casualmente da **oltre 1.000 brani italiani** (1958–2026, 150+ artisti italiani + parole chiave su iTunes Search IT) riproducendo **30 secondi veri del brano originale** in loop direttamente nel browser, con correzione automatica degli anni dei remaster tramite indice verificato + MusicBrainz (`first-release-date`).
- **Controller Xbox nativo:** D-Pad / stick analogico, tasti `A`, `B`, `X`, `Y` e vibrazione *dual-rumble* tramite Gamepad API.
- **Modalità opzionale Spotify Premium:** se hai Spotify Premium puoi comunque scegliere la scheda *Spotify Premium* per riprodurre brani interi via Spotify Connect.

---

## Come giocarci sulla Xbox (30 secondi)

1. Apri **Microsoft Edge** sulla tua Xbox.
2. Vai su: `https://andreavolpini-web.github.io/hitdeck-italia-xbox/` (salvalo nei preferiti!).
3. Clicca **⛶ Schermo intero** in alto a destra.
4. Premi il tasto **Menu (`≡`)** sul controller → **Usa controlli di gioco**.
5. Premi **`A` (GIOCA SUBITO)** e goditi la partita sul divano!

---

## Comandi Controller Xbox

| Tasto | Azione |
|---|---|
| `D-Pad ◀ ▶` / Stick sinistro | Sposta la carta misteriosa lungo la timeline |
| `A` | Conferma posizione / Avvia turno / Prossimo turno |
| `X` | Play / Pausa dell'audio |
| `Y` | Cambia brano (1 gettone) · Scegli sfidante **RUBA!** · +1 Gettone bonus |
| `B` | Indietro / Annulla sfida |

---

## Struttura del progetto

- `index.html` & `styles.css`: Interfaccia *10-foot UI* stile Vinyl Hi-Fi Club con giradischi animato, braccetto meccanico, equalizzatore `<canvas>`, copertine 45 giri per decennio, flip 3D e coriandoli.
- `src/free-catalog.js`: Motore gratuito senza login (`FreeItalianCatalogDeck` + `FreePreviewAudioPlayer`) con ricerca casuale iTunes IT, fallback JSONP e anti-remaster MusicBrainz.
- `src/deck.js`: 118 classici italiani verificati + pool di 150 artisti italiani (1958–2026).
- `src/game.js`: Motore puro del gioco (timeline, pareggi stesso anno, sfida **RUBA!**, gettoni per cambiare brano o comprare carta).
- `src/gamepad.js`: Supporto completo controller Xbox + vibrazione + tastiera.
- `src/spotify.js`: Integrazione opzionale Spotify Premium (PKCE + Spotify Connect).
