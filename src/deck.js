// Italian-first verified song catalog (1958–2025) + 120+ artist seeds for Spotify Infinite Italian Engine (1000+ tracks).
// Serves three roles:
// 1. Offline / Demo test deck with 100+ iconic Italian songs immediately playable without login.
// 2. Canonical original-year lookup table to override Spotify "Remastered / Greatest Hits" album dates.
// 3. Era-balanced Italian artist seed pool powering infinite dynamic track fetching via Spotify Search API.

export const ITALIAN_VERIFIED_HITS = [
  // --- 1950s & 1960s ---
  { id: "it-1958-volare", title: "Nel blu, dipinto di blu (Volare)", artist: "Domenico Modugno", year: 1958, era: "60s70s", hint: "Sanremo 1958 · Classico mondiale" },
  { id: "it-1960-il-cielo-in-una-stanza", title: "Il cielo in una stanza", artist: "Mina", year: 1960, era: "60s70s", hint: "Scritta da Gino Paoli" },
  { id: "it-1961-24000-baci", title: "24.000 baci", artist: "Adriano Celentano", year: 1961, era: "60s70s", hint: "Rock'n'roll a Sanremo" },
  { id: "it-1963-sapore-di-sale", title: "Sapore di sale", artist: "Gino Paoli", year: 1963, era: "60s70s", hint: "Arrangiamento di Ennio Morricone" },
  { id: "it-1964-se-telefonando", title: "Se telefonando", artist: "Mina", year: 1966, era: "60s70s", hint: "Musica di Morricone" },
  { id: "it-1965-il-mondo", title: "Il mondo", artist: "Jimmy Fontana", year: 1965, era: "60s70s", hint: "Gira il mondo gira..." },
  { id: "it-1966-nessuno-mi-puo-giudicare", title: "Nessuno mi può giudicare", artist: "Caterina Caselli", year: 1966, era: "60s70s", hint: "Casco d'oro · Beat italiano" },
  { id: "it-1967-la-canzone-di-marinella", title: "La canzone di Marinella", artist: "Fabrizio De André", year: 1964, era: "60s70s", hint: "Ballata cantautorale genovese" },
  { id: "it-1968-azzurro", title: "Azzurro", artist: "Adriano Celentano", year: 1968, era: "60s70s", hint: "Il pomeriggio è troppo azzurro..." },
  { id: "it-1968-la-bambola", title: "La bambola", artist: "Patty Pravo", year: 1968, era: "60s70s", hint: "No ragazzo no, tu non mi puoi..." },
  { id: "it-1969-acqua-azzurra", title: "Acqua azzurra, acqua chiara", artist: "Lucio Battisti", year: 1969, era: "60s70s", hint: "Battisti & Mogol" },
  { id: "it-1969-mi-ritorni-in-mente", title: "Mi ritorni in mente", artist: "Lucio Battisti", year: 1969, era: "60s70s", hint: "Bella come sei..." },

  // --- 1970s ---
  { id: "it-1970-la-canzone-del-sole", title: "La canzone del sole", artist: "Lucio Battisti", year: 1971, era: "60s70s", hint: "Tre accordi da spiaggia" },
  { id: "it-1970-eterna", title: "Eternità", artist: "Camaleonti", year: 1970, era: "60s70s", hint: "Sanremo 1970" },
  { id: "it-1971-4-marzo-1943", title: "4/3/1943", artist: "Lucio Dalla", year: 1971, era: "60s70s", hint: "Gesù Bambino · Bologna" },
  { id: "it-1971-pensieri-e-parole", title: "Pensieri e parole", artist: "Lucio Battisti", year: 1971, era: "60s70s", hint: "Doppia linea vocale iconica" },
  { id: "it-1971-tanta-voglia-di-lei", title: "Tanta voglia di lei", artist: "Pooh", year: 1971, era: "60s70s", hint: "Storico successo dei Pooh" },
  { id: "it-1972-piccolo-grande-amore", title: "Questo piccolo grande amore", artist: "Claudio Baglioni", year: 1972, era: "60s70s", hint: "Quella sua maglietta fina..." },
  { id: "it-1972-il-mio-canto-libero", title: "Il mio canto libero", artist: "Lucio Battisti", year: 1972, era: "60s70s", hint: "In un mondo che non ci vuole più" },
  { id: "it-1973-minuetto", title: "Minuetto", artist: "Mia Martini", year: 1973, era: "60s70s", hint: "Scritta da Califano" },
  { id: "it-1974-bella-senzanima", title: "Bella senz'anima", artist: "Riccardo Cocciante", year: 1974, era: "60s70s", hint: "Crescendo drammatico al piano" },
  { id: "it-1975-rimmel", title: "Rimmel", artist: "Francesco De Gregori", year: 1975, era: "60s70s", hint: "E qualcosa rimane fra le pagine chiare..." },
  { id: "it-1975-ma-il-cielo-e-sempre-piu-blu", title: "Ma il cielo è sempre più blu", artist: "Rino Gaetano", year: 1975, era: "60s70s", hint: "Chi vive in baracca, chi suda il salario" },
  { id: "it-1976-ancora-tu", title: "Ancora tu", artist: "Lucio Battisti", year: 1976, era: "60s70s", hint: "Non dovevamo vederci più?" },
  { id: "it-1977-ti-amo", title: "Ti amo", artist: "Umberto Tozzi", year: 1977, era: "60s70s", hint: "Successo internazionale" },
  { id: "it-1977-il-triangolo", title: "Il triangolo", artist: "Renato Zero", year: 1978, era: "60s70s", hint: "No, non l'avevo considerato" },
  { id: "it-1978-gianna", title: "Gianna", artist: "Rino Gaetano", year: 1978, era: "60s70s", hint: "Sanremo col cilindro e ukulele" },
  { id: "it-1978-tanti-auguri", title: "Tanti auguri", artist: "Raffaella Carrà", year: 1978, era: "60s70s", hint: "Com'è bello far l'amore da Trieste in giù" },
  { id: "it-1979-gloria", title: "Gloria", artist: "Umberto Tozzi", year: 1979, era: "60s70s", hint: "Diventata hit anche negli USA" },
  { id: "it-1979-albachiara", title: "Albachiara", artist: "Vasco Rossi", year: 1979, era: "60s70s", hint: "Respiri piano per non far rumore" },
  { id: "it-1979-lanno-che-verra", title: "L'anno che verrà", artist: "Lucio Dalla", year: 1979, era: "60s70s", hint: "Caro amico ti scrivo..." },
  { id: "it-1979-la-donna-cannone", title: "La donna cannone", artist: "Francesco De Gregori", year: 1983, era: "80s90s", hint: "Senza paura volerò" },

  // --- 1980s ---
  { id: "it-1980-con-il-nastro-rosa", title: "Con il nastro rosa", artist: "Lucio Battisti", year: 1980, era: "80s90s", hint: "Chissà chi sei..." },
  { id: "it-1980-napule-e", title: "Napule è", artist: "Pino Daniele", year: 1977, era: "60s70s", hint: "Mille culure · Napoli" },
  { id: "it-1981-centro-di-gravita", title: "Centro di gravità permanente", artist: "Franco Battiato", year: 1981, era: "80s90s", hint: "La voce del padrone" },
  { id: "it-1981-maledetta-primavera", title: "Maledetta primavera", artist: "Loretta Goggi", year: 1981, era: "80s90s", hint: "Che fretta c'era..." },
  { id: "it-1981-sara-perche-ti-amo", title: "Sarà perché ti amo", artist: "Ricchi e Poveri", year: 1981, era: "80s90s", hint: "Inno da festa italiana" },
  { id: "it-1982-felicita", title: "Felicità", artist: "Al Bano & Romina Power", year: 1982, era: "80s90s", hint: "Un bicchiere di vino con un panino" },
  { id: "it-1982-vado-al-massimo", title: "Vado al massimo", artist: "Vasco Rossi", year: 1982, era: "80s90s", hint: "Sanremo 1982 · Microfono in tasca" },
  { id: "it-1983-litaliano", title: "L'italiano", artist: "Toto Cutugno", year: 1983, era: "80s90s", hint: "Lasciatemi cantare..." },
  { id: "it-1983-vita-spericolata", title: "Vita spericolata", artist: "Vasco Rossi", year: 1983, era: "80s90s", hint: "Penultima a Sanremo, leggenda poi" },
  { id: "it-1983-vacanze-romane", title: "Vacanze romane", artist: "Matia Bazar", year: 1983, era: "80s90s", hint: "Synth elegante anni '80" },
  { id: "it-1984-terra-promessa", title: "Terra promessa", artist: "Eros Ramazzotti", year: 1984, era: "80s90s", hint: "Nuove Proposte Sanremo" },
  { id: "it-1984-notte-prima-degli-esami", title: "Notte prima degli esami", artist: "Antonello Venditti", year: 1984, era: "80s90s", hint: "Maturità · Cuore" },
  { id: "it-1985-ti-sento", title: "Ti sento", artist: "Matia Bazar", year: 1985, era: "80s90s", hint: "Voce straordinaria di Antonella Ruggiero" },
  { id: "it-1986-adesso-tu", title: "Adesso tu", artist: "Eros Ramazzotti", year: 1986, era: "80s90s", hint: "Vincitrice Sanremo 1986" },
  { id: "it-1986-caruso", title: "Caruso", artist: "Lucio Dalla", year: 1986, era: "80s90s", hint: "Te voglio bene assaje" },
  { id: "it-1987-si-puo-dare-di-piu", title: "Si può dare di più", artist: "Morandi, Ruggeri, Tozzi", year: 1987, era: "80s90s", hint: "Trio vincitore a Sanremo" },
  { id: "it-1987-senza-una-donna", title: "Senza una donna", artist: "Zucchero", year: 1987, era: "80s90s", hint: "Blue's · Blues emiliano" },
  { id: "it-1988-perdere-lamore", title: "Perdere l'amore", artist: "Massimo Ranieri", year: 1988, era: "80s90s", hint: "Quando si fa sera..." },
  { id: "it-1989-almeno-tu-nelluniverso", title: "Almeno tu nell'universo", artist: "Mia Martini", year: 1989, era: "80s90s", hint: "Premio della Critica Sanremo" },
  { id: "it-1989-diavolo-in-me", title: "Diavolo in me", artist: "Zucchero", year: 1989, era: "80s90s", hint: "Oro, incenso e birra" },
  { id: "it-1989-cosa-restera-degli-anni-80", title: "Cosa resterà degli anni '80", artist: "Raf", year: 1989, era: "80s90s", hint: "Nostalgia di fine decennio" },

  // --- 1990s ---
  { id: "it-1990-balliamo-sul-mondo", title: "Balliamo sul mondo", artist: "Ligabue", year: 1990, era: "80s90s", hint: "Esordio rock di Correggio" },
  { id: "it-1990-vattene-amore", title: "Vattene amore", artist: "Amedeo Minghi & Mietta", year: 1990, era: "80s90s", hint: "Trottolino amoroso..." },
  { id: "it-1991-gli-spari-sopra", title: "Gli spari sopra", artist: "Vasco Rossi", year: 1993, era: "80s90s", hint: "Rock duro anni '90" },
  { id: "it-1992-hanno-ucciso-luomo-ragno", title: "Hanno ucciso l'Uomo Ragno", artist: "883", year: 1992, era: "80s90s", hint: "Chi sia stato non si sa" },
  { id: "it-1993-la-solitudine", title: "La solitudine", artist: "Laura Pausini", year: 1993, era: "80s90s", hint: "Marco se n'è andato..." },
  { id: "it-1993-sei-un-mito", title: "Sei un mito", artist: "883", year: 1993, era: "80s90s", hint: "Nord Sud Ovest Est" },
  { id: "it-1994-penso-positivo", title: "Penso positivo", artist: "Jovanotti", year: 1994, era: "80s90s", hint: "Lorenzo 1994" },
  { id: "it-1994-come-saprei", title: "Come saprei", artist: "Giorgia", year: 1995, era: "80s90s", hint: "Vincitrice Sanremo 1995" },
  { id: "it-1995-certe-notti", title: "Certe notti", artist: "Ligabue", year: 1995, era: "80s90s", hint: "Buon compleanno Elvis" },
  { id: "it-1995-gli-anni", title: "Gli anni", artist: "883", year: 1995, era: "80s90s", hint: "La donna il sogno & il grande incubo" },
  { id: "it-1995-con-te-partiro", title: "Con te partirò", artist: "Andrea Bocelli", year: 1995, era: "80s90s", hint: "Successo lirico planetario" },
  { id: "it-1996-la-cura", title: "La cura", artist: "Franco Battiato", year: 1996, era: "80s90s", hint: "Ti proteggerò dalle paure..." },
  { id: "it-1996-piu-bella-cosa", title: "Più bella cosa", artist: "Eros Ramazzotti", year: 1996, era: "80s90s", hint: "Dove c'è musica" },
  { id: "it-1997-laura-non-ce", title: "Laura non c'è", artist: "Nek", year: 1997, era: "80s90s", hint: "È andata via..." },
  { id: "it-1998-blue-da-ba-dee", title: "Blue (Da Ba Dee)", artist: "Eiffel 65", year: 1998, era: "80s90s", hint: "Italo-dance da Torino" },
  { id: "it-1999-50-special", title: "50 Special", artist: "Lùnapop", year: 1999, era: "80s90s", hint: "Vespa sui colli bolognesi" },
  { id: "it-1999-lamour-toujours", title: "L'Amour Toujours", artist: "Gigi D'Agostino", year: 1999, era: "80s90s", hint: "Lento violento · Inno club" },
  { id: "it-1999-la-dura-legge-del-gol", title: "La dura legge del gol", artist: "883", year: 1997, era: "80s90s", hint: "Fai un gran bel gioco però..." },

  // --- 2000s ---
  { id: "it-2000-luce", title: "Luce (Tramonti a nord est)", artist: "Elisa", year: 2001, era: "2000s", hint: "Vincitrice Sanremo 2001" },
  { id: "it-2001-sally", title: "Sally", artist: "Vasco Rossi", year: 1996, era: "80s90s", hint: "Nessun pericolo... per te" },
  { id: "it-2001-xdono", title: "Xdono", artist: "Tiziano Ferro", year: 2001, era: "2000s", hint: "Esordio R&B italiano" },
  { id: "it-2002-sere-nere", title: "Sere nere", artist: "Tiziano Ferro", year: 2003, era: "2000s", hint: "111 · Ballata pop" },
  { id: "it-2003-fuori-dal-tunnel", title: "Fuori dal tunnel", artist: "Caparezza", year: 2003, era: "2000s", hint: "Verità supposte · Divertimento" },
  { id: "it-2004-un-senso", title: "Un senso", artist: "Vasco Rossi", year: 2004, era: "2000s", hint: "Buoni o cattivi" },
  { id: "it-2005-estate", title: "Estate", artist: "Negramaro", year: 2005, era: "2000s", hint: "Mentre tutto scorre" },
  { id: "it-2006-applausi-per-fibra", title: "Applausi per Fibra", artist: "Fabri Fibra", year: 2006, era: "2000s", hint: "Tradimento · Rap italiano" },
  { id: "it-2006-ti-regalero-una-rosa", title: "Ti regalerò una rosa", artist: "Simone Cristicchi", year: 2007, era: "2000s", hint: "Vincitrice Sanremo 2007" },
  { id: "it-2008-a-te", title: "A te", artist: "Jovanotti", year: 2008, era: "2000s", hint: "Safari · Dedica d'amore" },
  { id: "it-2008-non-ti-scordar-mai-di-me", title: "Non ti scordar mai di me", artist: "Giusy Ferreri", year: 2008, era: "2000s", hint: "Scritta da Tiziano Ferro" },
  { id: "it-2009-arisa-sincerita", title: "Sincerità", artist: "Arisa", year: 2009, era: "2000s", hint: "Nuove Proposte Sanremo" },

  // --- 2010s ---
  { id: "it-2010-il-piu-grande-spettacolo", title: "Il più grande spettacolo dopo il Big Bang", artist: "Jovanotti", year: 2011, era: "2010s", hint: "Ora · Stadi italiani" },
  { id: "it-2011-arrivera", title: "Arriverà", artist: "Modà ft. Emma", year: 2011, era: "2010s", hint: "Secondo posto Sanremo 2011" },
  { id: "it-2012-pes", title: "P.E.S.", artist: "Club Dogo ft. Giuliano Palma", year: 2012, era: "2010s", hint: "Rap milanese & videogiochi" },
  { id: "it-2013-lessenziale", title: "L'essenziale", artist: "Marco Mengoni", year: 2013, era: "2010s", hint: "Vincitrice Sanremo 2013" },
  { id: "it-2014-magnifico", title: "Magnifico", artist: "Fedez ft. Francesca Michielin", year: 2014, era: "2010s", hint: "Pop-Hoolista" },
  { id: "it-2015-roma-bangkok", title: "Roma-Bangkok", artist: "Baby K ft. Giusy Ferreri", year: 2015, era: "2010s", hint: "Tormentone diamante" },
  { id: "it-2016-andiamo-a-comandare", title: "Andiamo a comandare", artist: "Fabio Rovazzi", year: 2016, era: "2010s", hint: "Fenomeno YouTube estivo" },
  { id: "it-2016-cosa-mi-manchi-a-fare", title: "Cosa mi manchi a fare", artist: "Calcutta", year: 2015, era: "2010s", hint: "Mainstream · Indie italiano" },
  { id: "it-2017-occidentalis-karma", title: "Occidentali's Karma", artist: "Francesco Gabbani", year: 2017, era: "2010s", hint: "La scimmia nuda balla" },
  { id: "it-2017-la-musica-non-ce", title: "La musica non c'è", artist: "Coez", year: 2017, era: "2010s", hint: "Faccio un casino" },
  { id: "it-2017-riccione", title: "Riccione", artist: "Thegiornalisti", year: 2017, era: "2010s", hint: "Sotto il sole di Riccione" },
  { id: "it-2018-italiana", title: "Italiana", artist: "J-Ax & Fedez", year: 2018, era: "2010s", hint: "Estate 2018" },
  { id: "it-2018-90min", title: "90MIN", artist: "Salmo", year: 2018, era: "2010s", hint: "Playlist · Rap sardo" },
  { id: "it-2019-soldi", title: "Soldi", artist: "Mahmood", year: 2019, era: "2010s", hint: "Sanremo · Doppio applauso" },
  { id: "it-2019-mambo-salentino", title: "Mambo Salentino", artist: "Boomdabash ft. Alessandra Amoroso", year: 2019, era: "2010s", hint: "Tormentone pugliese" },

  // --- 2020s ---
  { id: "it-2020-ringo-starr", title: "Ringo Starr", artist: "Pinguini Tattici Nucleari", year: 2020, era: "2020s", hint: "In un mondo di John e di Paul" },
  { id: "it-2020-fai-rumore", title: "Fai rumore", artist: "Diodato", year: 2020, era: "2020s", hint: "Vincitrice Sanremo 2020" },
  { id: "it-2020-karaoke", title: "Karaoke", artist: "Boomdabash & Alessandra Amoroso", year: 2020, era: "2020s", hint: "Estate 2020" },
  { id: "it-2021-zitti-e-buoni", title: "Zitti e buoni", artist: "Måneskin", year: 2021, era: "2020s", hint: "Sanremo + Eurovision" },
  { id: "it-2021-musica-leggerissima", title: "Musica leggerissima", artist: "Colapesce Dimartino", year: 2021, era: "2020s", hint: "Metti un po' di musica leggera" },
  { id: "it-2021-mi-fai-impazzire", title: "Mi fai impazzire", artist: "Blanco & Sfera Ebbasta", year: 2021, era: "2020s", hint: "Hit estiva #1" },
  { id: "it-2022-brividi", title: "Brividi", artist: "Mahmood & Blanco", year: 2022, era: "2020s", hint: "Vincitrice Sanremo 2022" },
  { id: "it-2022-dove-si-balla", title: "Dove si balla", artist: "Dargen D'Amico", year: 2022, era: "2020s", hint: "Fregatene e balla" },
  { id: "it-2022-bellissima", title: "Bellissima", artist: "Annalisa", year: 2022, era: "2020s", hint: "Svolta elettropop" },
  { id: "it-2023-cenere", title: "Cenere", artist: "Lazza", year: 2023, era: "2020s", hint: "Secondo posto Sanremo · Multiplatino" },
  { id: "it-2023-due-vite", title: "Due vite", artist: "Marco Mengoni", year: 2023, era: "2020s", hint: "Vincitrice Sanremo 2023" },
  { id: "it-2023-italodisco", title: "Italodisco", artist: "The Kolors", year: 2023, era: "2020s", hint: "Questa non è Ibiza..." },
  { id: "it-2023-mon-amour", title: "Mon Amour", artist: "Annalisa", year: 2023, era: "2020s", hint: "Ho visto lei che bacia lui..." },
  { id: "it-2024-la-noia", title: "La noia", artist: "Angelina Mango", year: 2024, era: "2020s", hint: "Cumbia · Vincitrice Sanremo 2024" },
  { id: "it-2024-sinceramente", title: "Sinceramente", artist: "Annalisa", year: 2024, era: "2020s", hint: "Quando quando quando..." },
  { id: "it-2024-tuta-gold", title: "Tuta Gold", artist: "Mahmood", year: 2024, era: "2020s", hint: "Cinque cellulari nella tuta gold" },
  { id: "it-2024-i-pme-tu-pte", title: "I p' me, tu p' te", artist: "Geolier", year: 2024, era: "2020s", hint: "Rap napoletano a Sanremo" },
  { id: "it-2024-sesso-e-samba", title: "Sesso e Samba", artist: "Tony Effe & Gaia", year: 2024, era: "2020s", hint: "Tormentone estate 2024" },
  { id: "it-2025-balorda-nostalgia", title: "Balorda nostalgia", artist: "Olly", year: 2025, era: "2020s", hint: "Vincitrice Sanremo 2025" },
  { id: "it-2025-volevo-essere-un-duro", title: "Volevo essere un duro", artist: "Lucio Corsi", year: 2025, era: "2020s", hint: "Rivelazione Sanremo 2025" },

  // --- Extra verified classics frequently reissued on digital compilations ---
  { id: "it-1964-guerra-di-piero", title: "La guerra di Piero", artist: "Fabrizio De André", year: 1964, era: "60s70s", hint: "Classico cantautorale" },
  { id: "it-1967-bocca-di-rosa", title: "Bocca di Rosa", artist: "Fabrizio De André", year: 1967, era: "60s70s", hint: "Volume 1" },
  { id: "it-1969-dieci-ragazze", title: "Dieci ragazze", artist: "Lucio Battisti", year: 1969, era: "60s70s", hint: "Dieci ragazze per me" },
  { id: "it-1969-un-avventura", title: "Un'avventura", artist: "Lucio Battisti", year: 1969, era: "60s70s", hint: "Sanremo 1969" },
  { id: "it-1970-emozioni", title: "Emozioni", artist: "Lucio Battisti", year: 1970, era: "60s70s", hint: "Seguire con gli occhi un airone" },
  { id: "it-1970-il-pescatore", title: "Il pescatore", artist: "Fabrizio De André", year: 1970, era: "60s70s", hint: "All'ombra dell'ultimo sole" },
  { id: "it-1972-giardini-di-marzo", title: "I giardini di marzo", artist: "Lucio Battisti", year: 1972, era: "60s70s", hint: "Umanamente uomo: il sogno" },
  { id: "it-1972-piazza-grande", title: "Piazza Grande", artist: "Lucio Dalla", year: 1972, era: "60s70s", hint: "Sanremo · Bologna" },
  { id: "it-1973-alice", title: "Alice", artist: "Francesco De Gregori", year: 1973, era: "60s70s", hint: "Alice guarda i gatti" },
  { id: "it-1976-berta-filava", title: "Berta filava", artist: "Rino Gaetano", year: 1976, era: "60s70s", hint: "Mio fratello è figlio unico" },
  { id: "it-1976-mio-fratello", title: "Mio fratello è figlio unico", artist: "Rino Gaetano", year: 1976, era: "60s70s", hint: "Classico di Rino Gaetano" },
  { id: "it-1976-sfiorivano-le-viole", title: "Sfiorivano le viole", artist: "Rino Gaetano", year: 1976, era: "60s70s", hint: "Ballata poetica" },
  { id: "it-1978-a-mano-a-mano-cocciante", title: "A mano a mano", artist: "Riccardo Cocciante", year: 1978, era: "60s70s", hint: "Originale di Cocciante" },
  { id: "it-1978-nuntereggae-piu", title: "Nuntereggae più", artist: "Rino Gaetano", year: 1978, era: "60s70s", hint: "Satira reggae italiana" },
  { id: "it-1978-generale", title: "Generale", artist: "Francesco De Gregori", year: 1978, era: "60s70s", hint: "De Gregori 1978" },
  { id: "it-1979-je-so-pazzo", title: "Je so' pazzo", artist: "Pino Daniele", year: 1979, era: "60s70s", hint: "Pino Daniele 1979" },
  { id: "it-1980-futura", title: "Futura", artist: "Lucio Dalla", year: 1980, era: "80s90s", hint: "Dalla · Berlino" },
  { id: "it-1980-quanno-chiove", title: "Quanno chiove", artist: "Pino Daniele", year: 1980, era: "80s90s", hint: "Nero a metà" },
  { id: "it-1981-a-mano-a-mano-gaetano", title: "A mano a mano", artist: "Rino Gaetano", year: 1981, era: "80s90s", hint: "Celebre interpretazione di Rino Gaetano" },
  { id: "it-1981-siamo-solo-noi", title: "Siamo solo noi", artist: "Vasco Rossi", year: 1981, era: "80s90s", hint: "Inno generazionale" },
  { id: "it-1983-bollicine", title: "Bollicine", artist: "Vasco Rossi", year: 1983, era: "80s90s", hint: "Coca Cola" },
  { id: "it-1984-creuza-de-ma", title: "Creuza de mä", artist: "Fabrizio De André", year: 1984, era: "80s90s", hint: "Capolavoro in genovese" },
  { id: "it-1985-siamo-donne", title: "Siamo donne", artist: "Sabrina Salerno & Jo Squillo", year: 1991, era: "80s90s", hint: "Sanremo 1991" },
  { id: "it-1987-bello-e-impossibile", title: "Bello e impossibile", artist: "Gianna Nannini", year: 1986, era: "80s90s", hint: "Profumo" },
  { id: "it-1990-attenti-al-lupo", title: "Attenti al lupo", artist: "Lucio Dalla", year: 1990, era: "80s90s", hint: "Cambio · Scritta da Ron" },
  { id: "it-1990-el-diablo", title: "El Diablo", artist: "Litfiba", year: 1990, era: "80s90s", hint: "Rock italiano anni '90" },
  { id: "it-1991-quando", title: "Quando", artist: "Pino Daniele", year: 1991, era: "80s90s", hint: "Pensavo fosse amore..." },
  { id: "it-1993-vivere", title: "Vivere", artist: "Vasco Rossi", year: 1993, era: "80s90s", hint: "Gli spari sopra" },
  { id: "it-1995-come-mai", title: "Come mai", artist: "883", year: 1993, era: "80s90s", hint: "Nord Sud Ovest Est" },
  { id: "it-1997-fuori-dal-tempo", title: "Fuori dal tempo", artist: "Bluvertigo", year: 1997, era: "80s90s", hint: "Metallo non metallo" },
  { id: "it-1997-altre-forme-di-vita", title: "Altre forme di vita", artist: "Bluvertigo", year: 1997, era: "80s90s", hint: "Metallo non metallo" },
  { id: "it-1997-regina-di-cuori", title: "Regina di cuori", artist: "Litfiba", year: 1997, era: "80s90s", hint: "Mondi sommersi" },
  { id: "it-1998-rewind", title: "Rewind", artist: "Vasco Rossi", year: 1998, era: "80s90s", hint: "Canzoni per me" },
  { id: "it-1999-il-mio-corpo-che-cambia", title: "Il mio corpo che cambia", artist: "Litfiba", year: 1999, era: "80s90s", hint: "Infinito" },
  { id: "it-2000-tutti-i-miei-sbagli", title: "Tutti i miei sbagli", artist: "Subsonica", year: 2000, era: "2000s", hint: "Sanremo 2000" },
  { id: "it-2002-nuova-ossessione", title: "Nuova ossessione", artist: "Subsonica", year: 2002, era: "2000s", hint: "Amorematico" }
];

// 120+ Italian artists across every era to fuel the Spotify Infinite Italian Engine (1,000+ unique tracks!).
// Each artist can yield 8-15 distinct studio tracks via Spotify Search (market=IT), creating a ~1,200+ song pool.
export const ITALIAN_ARTIST_SEEDS = {
  "60s70s": [
    "Domenico Modugno", "Mina", "Adriano Celentano", "Gino Paoli", "Luigi Tenco",
    "Fabrizio De André", "Lucio Battisti", "Lucio Dalla", "Francesco De Gregori", "Rino Gaetano",
    "Patty Pravo", "Ornella Vanoni", "Mia Martini", "Loredana Bertè", "Raffaella Carrà",
    "Claudio Baglioni", "Antonello Venditti", "Riccardo Cocciante", "Umberto Tozzi", "Renato Zero",
    "Pooh", "Nomadi", "Equipe 84", "Caterina Caselli", "Gianni Morandi",
    "Massimo Ranieri", "Pino Daniele", "Ivano Fossati", "Francesco Guccini", "Roberto Vecchioni"
  ],
  "80s90s": [
    "Franco Battiato", "Vasco Rossi", "Zucchero", "Eros Ramazzotti", "Matia Bazar",
    "Ricchi e Poveri", "Toto Cutugno", "Raf", "Gianna Nannini", "Fiorella Mannoia",
    "Enrico Ruggeri", "Mango", "Luca Carboni", "Stadio", "Litfiba",
    "Ligabue", "883", "Max Pezzali", "Jovanotti", "Laura Pausini",
    "Giorgia", "Nek", "Biagio Antonacci", "Alex Britti", "Carmen Consoli",
    "Elio e le Storie Tese", "Articolo 31", "Subsonica", "Bluvertigo", "Eiffel 65",
    "Gigi D'Agostino", "Lùnapop", "Andrea Bocelli", "Samuele Bersani", "Daniele Silvestri"
  ],
  "2000s": [
    "Tiziano Ferro", "Elisa", "Cesare Cremonini", "Negramaro", "Caparezza",
    "Fabri Fibra", "Club Dogo", "Marracash", "Tiromancino", "Le Vibrazioni",
    "Gianluca Grignani", "Giusy Ferreri", "Arisa", "Malika Ayane", "Noemi",
    "Alessandra Amoroso", "Emma", "Marco Mengoni", "Modà", "Verdena",
    "Afterhours", "Baustelle", "Simone Cristicchi", "Irene Grandi", "Dolcenera"
  ],
  "2010s": [
    "Calcutta", "Coez", "Thegiornalisti", "Tommaso Paradiso", "Gazzelle",
    "Carl Brave", "Franco126", "Brunori Sas", "Lo Stato Sociale", "Levante",
    "Francesco Gabbani", "Fedez", "J-Ax", "Salmo", "Guè",
    "Sfera Ebbasta", "Ghali", "Tedua", "Rkomi", "Irama",
    "Ultimo", "Ermal Meta", "Fabrizio Moro", "Mahmood", "Baby K",
    "Boomdabash", "Takagi & Ketra", "Achille Lauro", "Gemitaiz", "MadMan"
  ],
  "2020s": [
    "Måneskin", "Pinguini Tattici Nucleari", "Annalisa", "Elodie", "Blanco",
    "Lazza", "Geolier", "Tananai", "Angelina Mango", "Rose Villain",
    "The Kolors", "Colapesce Dimartino", "Dargen D'Amico", "Diodato", "Madame",
    "Sangiovanni", "Ariete", "Mara Sattei", "Gaia", "Tony Effe",
    "Bresh", "Shiva", "Capo Plaza", "Olly", "Lucio Corsi",
    "Coma_Cose", "alfa", "Clara", "Rhove", "bnkr44"
  ]
};

export const PACK_OPTIONS = [
  {
    id: "infinite-italia",
    label: "Infinito Italia (1.000+ brani)",
    desc: "Pesca in continuo da 150 artisti italiani dal 1958 al 2026",
    eras: ["60s70s", "80s90s", "2000s", "2010s", "2020s"]
  },
  {
    id: "italia-classici",
    label: "Italia Classic ('60–'90)",
    desc: "Battisti, Mina, Celentano, Vasco, 883, Dalla, Battiato, Pausini",
    eras: ["60s70s", "80s90s"]
  },
  {
    id: "italia-2000-oggi",
    label: "Italia 2000–2026",
    desc: "Tiziano Ferro, Negramaro, Indie, Rap, Sanremo e hit recenti",
    eras: ["2000s", "2010s", "2020s"]
  },
  {
    id: "italia-2020s",
    label: "Nuova Generazione & Sanremo",
    desc: "Måneskin, Annalisa, Mahmood, Lazza, Geolier, Pinguini, Olly",
    eras: ["2010s", "2020s"]
  }
];

// Normalize song key for canonical year matching
export function normalizeSongKey(title, artist) {
  const cleanTitle = (title || "")
    .toLowerCase()
    .replace(/\s*[-–(].*(remaster|live|version|radio edit|bonus|feat\.|ft\.|deluxe|anniversary|mono|stereo).*/gi, "")
    .replace(/[^a-z0-9àèéìòù]/g, "");
  const primaryArtist = (artist || "").split(/[,&]|feat\.|ft\./i)[0].toLowerCase().replace(/[^a-z0-9àèéìòù]/g, "");
  return `${primaryArtist}::${cleanTitle}`;
}

const VERIFIED_YEAR_MAP = new Map(
  ITALIAN_VERIFIED_HITS.map((song) => [normalizeSongKey(song.title, song.artist), song.year])
);

export function lookupVerifiedYear(title, artist) {
  return VERIFIED_YEAR_MAP.get(normalizeSongKey(title, artist)) || null;
}

// Historical career bounds [minYear, maxYear] for classic/disbanded/deceased Italian artists
// Prevents posthumous compilations or digital reissues (e.g. Rino Gaetano 2009) from ever passing as real release years.
export const ARTIST_CAREER_BOUNDS = {
  luigitenco: [1959, 1967],
  rinogaetano: [1973, 1981],
  luciobattisti: [1966, 1994],
  domenicomodugno: [1954, 1994],
  miamartini: [1971, 1995],
  fabriziodeandre: [1961, 1999],
  fabriziodeandré: [1961, 1999],
  luciodalla: [1964, 2012],
  jimmyfontana: [1961, 2013],
  mango: [1976, 2014],
  pinodaniele: [1977, 2015],
  raffaellacarrà: [1970, 2018],
  raffaellacarra: [1970, 2018],
  francobattiato: [1971, 2019],
  totocutugno: [1976, 2013],
  "883": [1992, 2003],
  lùnapop: [1999, 2001],
  lunapop: [1999, 2001],
  bluvertigo: [1995, 2008],
  thegiornalisti: [2011, 2019],
  equipe84: [1964, 1979],
  caterinacaselli: [1966, 1975],
  eiffel65: [1998, 2006],
  articolo31: [1993, 2024],
  clubdogo: [2003, 2024],
  albanoerominapower: [1975, 2020],
  matiabazar: [1975, 2015],
  pooh: [1966, 2016]
};

export function getArtistCareerBounds(artistStr) {
  const primary = (artistStr || "")
    .split(/\s*(?:,|&|feat\.?|ft\.?)\s*/i)[0]
    .toLowerCase()
    .replace(/[^a-z0-9àèéìòù]/g, "");
  return ARTIST_CAREER_BOUNDS[primary] || null;
}

export function getDemoSongsByPack(packId) {
  const pack = PACK_OPTIONS.find((p) => p.id === packId) || PACK_OPTIONS[0];
  const filtered = ITALIAN_VERIFIED_HITS.filter((s) => pack.eras.includes(s.era));
  return filtered.length >= 12 ? filtered : [...ITALIAN_VERIFIED_HITS];
}

export function getArtistPoolForPack(packId) {
  const pack = PACK_OPTIONS.find((p) => p.id === packId) || PACK_OPTIONS[0];
  const pool = [];
  for (const era of pack.eras) {
    if (ITALIAN_ARTIST_SEEDS[era]) {
      pool.push(...ITALIAN_ARTIST_SEEDS[era].map((name) => ({ name, era })));
    }
  }
  return pool;
}

export function getTotalSeededArtistCount() {
  return Object.values(ITALIAN_ARTIST_SEEDS).reduce((sum, arr) => sum + arr.length, 0);
}
