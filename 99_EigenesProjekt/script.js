// =====================================================================
//  Einstellungen
// =====================================================================
const T = 60;                 // Grösse eines Feldes (Spieler, Block, Stachel) in Pixel
const TEMPO = 624;            // so viele Pixel pro Sekunde läuft der Würfel nach rechts (bei tempo 1)
const SCHWERKRAFT = 5460;     // zieht den Würfel nach unten (Pixel pro Sekunde²)
const SPRUNGKRAFT = 1200;     // Startgeschwindigkeit nach oben beim Springen
const PAD_KRAFT = 1650;       // Startgeschwindigkeit auf einem gelben Sprungpad
const MAX_FALL = 1800;        // schneller als das fällt der Würfel nie
const SCHRITT = 1 / 240;      // die Physik wird 240 mal pro Sekunde berechnet
const DREH_TEMPO = 410;       // Drehung in der Luft (Grad pro Sekunde)
const LANDE_TOLERANZ = 14;    // so viele Pixel darf man "unter" der Blockkante sein und landet trotzdem

// Die Levels selbst stehen im Ordner "levels" (level1.js, level2.js, ...)
// und die Namen/Farben in levels/info.js

// =====================================================================
//  Level aufbauen: aus den Zeichen werden Objekte mit Position
// =====================================================================
function baueLevel(daten, tempo) {
    const objekte = [];
    let startSpalte = 0;

    for (const teil of daten) {
        const breite = Math.max(...teil.map(zeile => zeile.length));

        teil.forEach((zeile, index) => {
            const hoehe = teil.length - 1 - index;   // unterste Zeile = Höhe 0

            for (let s = 0; s < zeile.length; s++) {
                const zeichen = zeile[s];
                const x = (startSpalte + s) * T;
                const y = hoehe * T;

                if (zeichen === "#") objekte.push({ typ: "block", x, y });
                if (zeichen === "^") objekte.push({ typ: "stachel", x, y });
                if (zeichen === "_") objekte.push({ typ: "pad", x, y });
                if (zeichen === "o") objekte.push({ typ: "kugel", x, y, nummer: objekte.length });
            }
        });

        startSpalte += breite;
    }

    // Objekte nach Spalte sortieren, damit wir beim Prüfen nur die
    // Objekte in der Nähe des Spielers anschauen müssen
    const spalten = [];
    for (const o of objekte) {
        const s = Math.floor(o.x / T);
        if (!spalten[s]) spalten[s] = [];
        spalten[s].push(o);
    }

    return {
        objekte,
        spalten,
        tempo: TEMPO * tempo,
        ende: (startSpalte + 6) * T,   // hier ist das Ziel
    };
}

// =====================================================================
//  Physik (ein kleiner Zeitschritt)
// =====================================================================
function neuerZustand() {
    return {
        x: 0,           // linke Kante des Würfels in der Welt
        y: 0,           // Unterkante des Würfels (0 = Boden)
        vy: 0,          // Geschwindigkeit nach oben (+) bzw. unten (-)
        rot: 0,         // Drehung in Grad
        amBoden: true,
        kugel: -1,      // welcher Sprungring zuletzt benutzt wurde
        pads: 0,        // wie viele Sprungpads schon benutzt wurden (für den Sound)
        tot: false,
        geschafft: false,
    };
}

function ueberlappt(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function physikSchritt(z, gedrueckt, level) {
    if (z.tot || z.geschafft) return;

    // Springen (nur wenn man auf etwas steht). Gedrückt halten = immer wieder springen
    if (z.amBoden && gedrueckt) {
        z.vy = SPRUNGKRAFT;
        z.amBoden = false;
    }

    // Schwerkraft
    z.vy = Math.max(z.vy - SCHWERKRAFT * SCHRITT, -MAX_FALL);

    const altY = z.y;
    z.x += level.tempo * SCHRITT;
    z.y += z.vy * SCHRITT;
    z.amBoden = false;

    // Boden
    if (z.y <= 0) {
        z.y = 0;
        z.vy = 0;
        z.amBoden = true;
    }

    // Objekte in der Nähe prüfen
    const spalte = Math.floor(z.x / T);
    for (let s = spalte - 1; s <= spalte + 2; s++) {
        const liste = level.spalten[s];
        if (!liste) continue;

        for (const o of liste) {
            if (o.typ === "block") {
                if (ueberlappt(z.x, z.y, T, T, o.x, o.y, T, T)) {
                    const oben = o.y + T;
                    if (altY >= oben - LANDE_TOLERANZ) {
                        // von oben gekommen -> auf dem Block stehen bleiben
                        z.y = oben;
                        if (z.vy <= 0) {
                            z.vy = 0;
                            z.amBoden = true;
                        }
                    } else {
                        // seitlich oder von unten in den Block -> tot
                        z.tot = true;
                        return;
                    }
                }
            } else if (o.typ === "stachel") {
                // Stacheln haben eine kleine Trefferzone in der Mitte (wie im echten Spiel)
                if (ueberlappt(z.x + 4, z.y + 4, T - 8, T - 8,
                               o.x + T * 0.35, o.y, T * 0.3, T * 0.55)) {
                    z.tot = true;
                    return;
                }
            } else if (o.typ === "pad") {
                // Sprungpad: springt automatisch sehr hoch
                if (z.vy <= 0 && ueberlappt(z.x, z.y, T, T, o.x, o.y, T, T * 0.25)) {
                    z.vy = PAD_KRAFT;
                    z.amBoden = false;
                    z.pads++;
                }
            } else if (o.typ === "kugel") {
                // Sprungring: in der Luft springen, wenn man drückt während man ihn berührt
                if (gedrueckt && z.kugel !== o.nummer && ueberlappt(z.x, z.y, T, T, o.x, o.y, T, T)) {
                    z.vy = SPRUNGKRAFT;
                    z.amBoden = false;
                    z.kugel = o.nummer;
                }
            }
        }
    }

    // Drehung: in der Luft drehen, am Boden auf die nächste gerade Seite einrasten
    if (z.amBoden) {
        const ziel = Math.round(z.rot / 90) * 90;
        z.rot += (ziel - z.rot) * 0.25;
    } else {
        z.rot += DREH_TEMPO * SCHRITT;
    }

    if (z.x >= level.ende) {
        z.geschafft = true;
    }
}

// =====================================================================
//  Speichern (bleibt auch nach dem Schliessen des Browsers erhalten)
//  Jedes Level hat seine eigene Bestleistung und eigene Versuche.
// =====================================================================
function ladeZahl(name) {
    return Number(localStorage.getItem(name)) || 0;
}

function bestleistung(nummer) {
    return ladeZahl("bestleistung_" + nummer);
}

function versuche(nummer) {
    return ladeZahl("versuche_" + nummer);
}

function speichereErgebnis(nummer, prozent) {
    localStorage.setItem("letzterVersuch_" + nummer, prozent);
    if (prozent > bestleistung(nummer)) {
        localStorage.setItem("bestleistung_" + nummer, prozent);
        localStorage.setItem("neuerRekord", nummer);
    }
}

// Alte Speicherstände (aus der Zeit mit nur einem Level) zu Level 1 verschieben
if (typeof localStorage !== "undefined" && localStorage.getItem("bestleistung") !== null) {
    localStorage.setItem("bestleistung_1", Math.max(ladeZahl("bestleistung"), bestleistung(1)));
    localStorage.setItem("versuche_1", ladeZahl("versuche") + versuche(1));
    localStorage.removeItem("bestleistung");
    localStorage.removeItem("versuche");
    localStorage.removeItem("letzterVersuch");
}

// =====================================================================
//  Das Spiel im Browser
// =====================================================================
function starteSpiel() {
    const nummer = Number(document.body.dataset.level);
    const info = LEVEL_INFOS[nummer - 1];
    const level = baueLevel(LEVEL, info.tempo);

    const welt = document.getElementById("welt");
    const player = document.getElementById("player");
    const hintergrund = document.getElementById("hintergrund");
    const boden = document.getElementById("boden");
    const ladebalken = document.getElementById("ladebalken");
    const prozentText = document.getElementById("prozent");
    const meldung = document.getElementById("meldung");

    // Versuch zählen
    const versuch = versuche(nummer) + 1;
    localStorage.setItem("versuche_" + nummer, versuch);
    localStorage.setItem("gewaehltesLevel", nummer);

    // Alle Objekte als <div> in die Welt setzen
    const belegt = new Set(
        level.objekte.filter(o => o.typ === "block").map(o => o.x + "," + o.y)
    );
    for (const o of level.objekte) {
        const div = document.createElement("div");
        div.className = o.typ;
        div.style.left = o.x + "px";
        div.style.bottom = o.y + "px";

        // Blöcke bekommen nur dort einen hellen Rand, wo kein anderer Block anschliesst
        if (o.typ === "block") {
            if (!belegt.has(o.x + "," + (o.y + T))) div.style.borderTopWidth = "3px";
            if (!belegt.has((o.x + T) + "," + o.y)) div.style.borderRightWidth = "3px";
            if (!belegt.has((o.x - T) + "," + o.y)) div.style.borderLeftWidth = "3px";
            if (o.y > 0 && !belegt.has(o.x + "," + (o.y - T))) div.style.borderBottomWidth = "3px";
        }
        o.div = div;
        welt.appendChild(div);
    }

    // Ziellinie
    const ziel = document.createElement("div");
    ziel.className = "ziel";
    ziel.style.left = level.ende + "px";
    welt.appendChild(ziel);

    // "Level 2 – Blockland" und "Versuch 3" Schrift am Anfang
    const versuchText = document.createElement("div");
    versuchText.className = "versuch-text";
    versuchText.innerHTML = "<small>Level " + nummer + " – " + info.name + "</small><br>Versuch " + versuch;
    // kleiner Tipp, wenn man beim "unmöglichen" Level schon oft gestorben ist
    if (info.wartenAufStart && versuch > 5) {
        versuchText.innerHTML += "<br><small>Tipp: Vielleicht einfach nie loslassen ...</small>";
    }
    versuchText.style.left = 5 * T + "px";
    versuchText.style.bottom = 4 * T + "px";
    welt.appendChild(versuchText);

    const z = neuerZustand();
    let gedrueckt = false;
    let rest = 0;
    let letzteZeit = performance.now();
    let spurZaehler = 0;
    let vorbei = false;
    let letzteKugel = -1;
    let letztePads = 0;

    // Grösse an den Bildschirm anpassen: auf kleinen Bildschirmen wird die Welt verkleinert,
    // damit über dem Boden immer mindestens 8 Felder Höhe Platz haben
    // und man in der Breite mindestens 12 Felder sieht (wichtig auf dem Handy hochkant)
    let massstab = 1;
    function groesseAnpassen() {
        const platz = window.innerHeight - boden.offsetHeight - 50;
        massstab = Math.min(1, platz / (8 * T), window.innerWidth / (12 * T));
    }
    groesseAnpassen();
    window.addEventListener("resize", groesseAnpassen);

    // Musik vom Level starten.
    // Bei Levels mit "wartenAufStart" steht der Würfel still, bis man das erste Mal drückt.
    let gestartet = !info.wartenAufStart;
    if (gestartet) {
        Ton.starteMusik(nummer);
    } else {
        meldung.textContent = "Drücke die Leertaste zum Starten";
        meldung.classList.add("zeigen", "klein");
    }

    // ---------- Steuerung ----------
    document.addEventListener("keydown", (e) => {
        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
            e.preventDefault();
            gedrueckt = true;
        }
        if (e.code === "Escape") {
            window.location.href = "auswahl.html";
        }
        if (e.code === "KeyM") {
            Ton.umschalten();
        }
    });
    document.addEventListener("keyup", (e) => {
        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
            gedrueckt = false;
        }
    });
    document.addEventListener("mousedown", (e) => { if (e.button === 0) gedrueckt = true; });
    document.addEventListener("mouseup", (e) => { if (e.button === 0) gedrueckt = false; });
    document.addEventListener("touchstart", (e) => { e.preventDefault(); gedrueckt = true; }, { passive: false });
    document.addEventListener("touchend", () => { gedrueckt = false; });

    // ---------- Hauptschleife ----------
    function schleife(jetzt) {
        // Warten, bis der Spieler das erste Mal drückt
        if (!gestartet) {
            letzteZeit = jetzt;
            zeichnen();
            if (gedrueckt) {
                gestartet = true;
                meldung.classList.remove("zeigen", "klein");
                Ton.starteMusik(nummer);
            }
            requestAnimationFrame(schleife);
            return;
        }

        // Physik in festen kleinen Schritten rechnen -> immer gleich, egal wie schnell der PC ist
        rest += Math.min((jetzt - letzteZeit) / 1000, 0.1);
        letzteZeit = jetzt;
        while (rest >= SCHRITT) {
            physikSchritt(z, gedrueckt, level);
            rest -= SCHRITT;
        }

        zeichnen();

        if (z.tot && !vorbei) {
            vorbei = true;
            sterben();
        } else if (z.geschafft && !vorbei) {
            vorbei = true;
            gewinnen();
        }

        if (!vorbei) requestAnimationFrame(schleife);
    }

    function prozent() {
        return Math.min(Math.floor((z.x / level.ende) * 100), 100);
    }

    function zeichnen() {
        // Kamera: der Würfel bleibt bei 30 % der Bildschirmbreite
        const kamera = z.x - (window.innerWidth * 0.3) / massstab;
        welt.style.transform = "scale(" + massstab + ") translateX(" + (-kamera) + "px)";
        hintergrund.style.backgroundPositionX = (-kamera * massstab * 0.15) + "px";
        boden.style.backgroundPositionX = (-kamera * massstab) + "px";

        player.style.left = z.x + "px";
        player.style.bottom = z.y + "px";
        player.style.transform = "rotate(" + z.rot + "deg)";

        // Farbe ändert sich langsam im Verlauf des Levels
        const p = z.x / level.ende;
        document.body.style.setProperty("--farbe", info.farbe + p * 90);

        // Fortschritt
        ladebalken.style.width = p * 100 + "%";
        prozentText.textContent = prozent() + "%";

        // Sprungring leuchtet kurz auf, wenn er benutzt wurde
        if (z.kugel !== letzteKugel) {
            letzteKugel = z.kugel;
            const k = level.objekte.find(o => o.nummer === z.kugel);
            if (k) k.div.classList.add("benutzt");
            Ton.ring();
        }

        // Sound beim Sprungpad
        if (z.pads !== letztePads) {
            letztePads = z.pads;
            Ton.pad();
        }

        // kleine Spur hinter dem Würfel, wenn er am Boden rutscht
        spurZaehler++;
        if (z.amBoden && spurZaehler % 3 === 0) {
            const spur = document.createElement("div");
            spur.className = "spur";
            spur.style.left = z.x - 6 + "px";
            spur.style.bottom = z.y + Math.random() * 10 + "px";
            welt.appendChild(spur);
            setTimeout(() => spur.remove(), 400);
        }
    }

    function sterben() {
        speichereErgebnis(nummer, prozent());
        Ton.tod();

        player.style.display = "none";

        // Explosion aus kleinen Quadraten
        for (let i = 0; i < 18; i++) {
            const teil = document.createElement("div");
            teil.className = "splitter";
            const winkel = Math.random() * Math.PI * 2;
            const weite = 60 + Math.random() * 140;
            teil.style.left = z.x + T / 2 + "px";
            teil.style.bottom = z.y + T / 2 + "px";
            teil.style.setProperty("--dx", Math.cos(winkel) * weite + "px");
            teil.style.setProperty("--dy", Math.sin(winkel) * weite + "px");
            welt.appendChild(teil);
        }
        const ring = document.createElement("div");
        ring.className = "ring";
        ring.style.left = z.x + T / 2 + "px";
        ring.style.bottom = z.y + T / 2 + "px";
        welt.appendChild(ring);

        // zurück zur Levelauswahl
        setTimeout(() => {
            window.location.href = "auswahl.html";
        }, 1100);
    }

    function gewinnen() {
        speichereErgebnis(nummer, 100);
        Ton.sieg();
        prozentText.textContent = "100%";
        ladebalken.style.width = "100%";
        meldung.textContent = "Level geschafft!";
        meldung.classList.add("zeigen");
        setTimeout(() => {
            window.location.href = "auswahl.html";
        }, 3000);
    }

    requestAnimationFrame(schleife);
}

// =====================================================================
//  Levelauswahl
// =====================================================================
function zeigeAuswahl() {
    let gewaehlt = Math.min(Math.max(ladeZahl("gewaehltesLevel"), 1), LEVEL_INFOS.length);

    const karte = document.getElementById("karte");
    const punkte = document.getElementById("punkte");

    // Kleine Übersicht aller Levels unten
    LEVEL_INFOS.forEach((info, i) => {
        const nummer = i + 1;
        const punkt = document.createElement("button");
        punkt.className = "punkt";
        punkt.innerHTML = "<b>" + nummer + "</b><span>" + bestleistung(nummer) + "%</span>";
        if (bestleistung(nummer) >= 100) punkt.classList.add("fertig");
        punkt.addEventListener("click", () => {
            gewaehlt = nummer;
            Ton.klick();
            anzeigen();
        });
        punkte.appendChild(punkt);
    });

    function anzeigen() {
        const info = LEVEL_INFOS[gewaehlt - 1];
        const best = bestleistung(gewaehlt);

        document.body.style.setProperty("--farbe", info.farbe);
        document.getElementById("level-nummer").textContent = "Level " + gewaehlt;
        document.getElementById("level-name").textContent = info.name;

        const schwierigkeit = document.getElementById("level-schwierigkeit");
        schwierigkeit.textContent = info.schwierigkeit;
        schwierigkeit.className = "schwierigkeit stufe" + gewaehlt;

        document.getElementById("level-prozent").textContent = best + "%";
        document.getElementById("level-balken").style.width = best + "%";
        document.getElementById("level-versuche").textContent = "Versuche: " + versuche(gewaehlt);

        // letzter Versuch / neuer Rekord
        let text = "";
        const letzter = localStorage.getItem("letzterVersuch_" + gewaehlt);
        if (letzter !== null) text = "Letzter Versuch: " + letzter + "%";
        if (localStorage.getItem("neuerRekord") === String(gewaehlt)) text += "  –  Neuer Rekord!";
        document.getElementById("level-letzter").textContent = text;

        karte.classList.toggle("fertig", best >= 100);

        // kleine Animation beim Wechseln
        karte.classList.remove("wechsel");
        void karte.offsetWidth;
        karte.classList.add("wechsel");

        [...punkte.children].forEach((p, i) => p.classList.toggle("aktiv", i + 1 === gewaehlt));
        localStorage.setItem("gewaehltesLevel", gewaehlt);
    }

    function wechseln(richtung) {
        gewaehlt += richtung;
        if (gewaehlt < 1) gewaehlt = LEVEL_INFOS.length;
        if (gewaehlt > LEVEL_INFOS.length) gewaehlt = 1;
        localStorage.removeItem("neuerRekord");
        Ton.klick();
        anzeigen();
    }

    function spielen() {
        localStorage.removeItem("neuerRekord");
        Ton.start();
        // kurz warten, damit man den Start-Sound noch hört
        setTimeout(() => {
            window.location.href = "level" + gewaehlt + ".html";
        }, 250);
    }

    // Ton an/aus Knopf
    const tonKnopf = document.getElementById("ton-knopf");
    function tonKnopfAnzeigen() {
        tonKnopf.textContent = Ton.istAn() ? "🔊 Ton an" : "🔇 Ton aus";
    }
    tonKnopf.addEventListener("click", () => {
        Ton.umschalten();
        tonKnopfAnzeigen();
        Ton.klick();
    });
    tonKnopfAnzeigen();

    document.getElementById("links").addEventListener("click", () => wechseln(-1));
    document.getElementById("rechts").addEventListener("click", () => wechseln(1));
    document.getElementById("play").addEventListener("click", spielen);

    document.addEventListener("keydown", (e) => {
        if (e.code === "ArrowLeft" || e.code === "KeyA") wechseln(-1);
        if (e.code === "ArrowRight" || e.code === "KeyD") wechseln(1);
        if (e.code === "Space" || e.code === "Enter") {
            e.preventDefault();
            spielen();
        }
        if (e.code === "Escape") window.location.href = "index.html";
        if (e.code === "KeyM") {
            Ton.umschalten();
            tonKnopfAnzeigen();
        }
    });

    anzeigen();
}

// =====================================================================
//  Startbildschirm: Gesamtfortschritt anzeigen
// =====================================================================
function zeigeStartbildschirm() {
    let geschafft = 0;
    let summe = 0;
    let alleVersuche = 0;
    for (let n = 1; n <= LEVEL_INFOS.length; n++) {
        if (bestleistung(n) >= 100) geschafft++;
        summe += bestleistung(n);
        alleVersuche += versuche(n);
    }
    const gesamt = Math.floor(summe / LEVEL_INFOS.length);

    document.getElementById("geschafft").textContent = geschafft + " / " + LEVEL_INFOS.length;
    document.getElementById("rekord-fuellung").style.width = gesamt + "%";
    document.getElementById("gesamt").textContent = "Gesamtfortschritt: " + gesamt + "%";
    document.getElementById("versuche").textContent = alleVersuche;

    document.addEventListener("keydown", (e) => {
        if (e.code === "Space" || e.code === "Enter") {
            window.location.href = "auswahl.html";
        }
    });
}

// Je nach Seite das Richtige starten
if (typeof document !== "undefined") {
    if (document.getElementById("welt")) {
        starteSpiel();
    } else if (document.getElementById("karte")) {
        zeigeAuswahl();
    } else if (document.getElementById("geschafft")) {
        zeigeStartbildschirm();
    }
}
