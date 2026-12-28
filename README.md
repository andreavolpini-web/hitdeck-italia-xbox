# HitDeck Italia — Prototipo Giocabile Xbox + Spotify (Catalogo Casuale)

Party game musicale ispirato a **Hitster**, progettato fin dal primo giorno per:
1. **Test immediato** su PC (tastiera, mouse o **controller Xbox** collegato via USB/Bluetooth) e su **Microsoft Edge della Xbox**.
2. **Pesca casuale infinita di musica italiana dal catalogo Spotify (`market=IT`)** — **senza usare le tue playlist o i tuoi preferiti** — combinando query casuali per anno/parole italiane + rotazione su oltre 140 artisti italiani dal 1958 al 2026, con correttore anti-remaster via dizionario verificato + MusicBrainz (`first-release-date`).
3. **Conversione rapida in vera App Xbox nativa (UWP / Developer Mode)** grazie alla separazione netta tra motore di gioco (`src/game.js`), controller (`src/gamepad.js`), audio/Spotify (`src/spotify.js`) e ponte host (`src/xbox-bridge.js`).

---

## Struttura del progetto

- `index.html` & `styles.css`: Interfaccia *10-foot UI* ottimizzata per TV da salotto con barra leggenda tasti Xbox (`A`, `B`, `X`, `Y`, `D-PAD`).
- `src/deck.js`: 100+ classici italiani verificati (1958–2025) per la **Modalità Demo offline** + pool di **140+ artisti italiani** per la pesca casuale su Spotify.
- `src/spotify.js`: Client **Spotify Web API 2026 (PKCE)** + **Spotify Connect** + `SpotifyRandomCatalogDeck` (pesca casuale infinita dal catalogo globale Spotify Italia, zero accesso a playlist/preferiti).
- `src/gamepad.js`: Supporto completo al controller Xbox tramite Gamepad API (D-pad, stick analogico, tasti `A/B/X/Y`, **vibrazione dual-rumble**) + tastiera.
- `src/game.js`: Motore puro del gioco (timeline cronologica, pareggi stesso anno, sfida **RUBA!**, gettoni per cambiare brano o comprare carta gratis).
- `src/xbox-bridge.js`: Layer di astrazione pronto per l'impacchettamento in **Xbox UWP WebView2**.

---

## 1. Come testarlo subito su PC con il tuo Spotify Premium

> **Regola Spotify 2026:** per i redirect locali Spotify richiede **`127.0.0.1`** (non `localhost`) e un account **Spotify Premium** per creare l'app nel *Personal Tier* e controllare la riproduzione via Spotify Connect.

1. Avvia un server locale sulla cartella del progetto:
   ```bash
   python3 -m http.server 8080 --bind 127.0.0.1
   ```
2. Apri nel browser: `http://127.0.0.1:8080/`
3. Su [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard):
   - Crea una nuova app (seleziona **Web API**).
   - Aggiungi come **Redirect URI**: `http://127.0.0.1:8080/`
   - Copia il **Client ID**.
4. Apri l'app **Spotify** sulla tua **Xbox** (o su una cassa / PC in salotto) così risulta visibile su Spotify Connect.
5. In HitDeck Italia seleziona **Spotify Catalogo Casuale (∞ Italia)**, incolla il Client ID, clicca **Connetti Spotify (PKCE)** e scegli la tua Xbox nella lista dispositivi!

---

## 2. Come trasformarlo in una vera App Xbox (Developer Mode)

Hai due percorsi rapidissimi per portare questo stesso codice sulla tua Xbox:

### Percorso A — App UWP con WebView2 (il più veloce, riusi il 100% del codice)
1. Su Windows apri **Visual Studio 2022+** con il workload **Universal Windows Platform development** (Windows 10/11 SDK).
2. Crea un progetto **Blank App (Universal Windows - C#)** con target Xbox (`Windows.Xbox`).
3. Aggiungi il controllo **WebView2** a schermo intero e impacchetta i file di questa cartella dentro `Assets/www/`.
4. Mappa la cartella locale con `SetVirtualHostNameToFolderMapping("hitdeck.local", ...)` oppure servi via HTTPS per il Redirect URI di Spotify, collegando `window.chrome.webview.postMessage` (già predisposto in `src/xbox-bridge.js`).
5. Attiva la **Xbox Developer Mode** sulla console, connetti Visual Studio tramite IP remoto (`Device Portal`) e premi **Deploy**!

### Percorso B — Porting nativo C# / XAML (o Unity)
- Tutta la logica di `src/game.js` e `src/spotify.js` è completamente priva di dipendenze dal DOM: possiamo tradurla 1:1 in classi C# (`HitDeckGame.cs`, `SpotifyRandomCatalog.cs`) con UI XAML nativa o carte 3D in Unity.
