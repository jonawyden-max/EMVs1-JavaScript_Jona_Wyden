// =====================================================================
//  Sounds und Musik
//  Alles wird mit der Web Audio API direkt im Browser erzeugt,
//  man braucht also keine Musikdateien.
// =====================================================================
const Ton = (() => {
    let ctx = null;          // AudioContext (der "Lautsprecher" des Browsers)
    let master = null;       // Gesamtlautstärke
    let musikGain = null;    // Lautstärke der Musik
    let bassFilter = null;
    let rauschPuffer = null; // weisses Rauschen für Schlagzeug und Explosion
    let musikTimer = null;
    let an = localStorage.getItem("ton") !== "aus";

    // ---------- Musik für jedes Level ----------
    // bpm     = Tempo (Schläge pro Minute)
    // grund   = Grundton als MIDI-Nummer (57 = A, 60 = C)
    // akkorde = 4 Akkorde (Halbtöne über dem Grundton), jeder dauert einen Takt
    // stampf  = true: Bassdrum auf jedem Schlag (mehr Energie)
    const LIEDER = [
        { bpm: 140, grund: 57, stampf: false, akkorde: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]] },
        { bpm: 135, grund: 60, stampf: false, akkorde: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]] },
        { bpm: 145, grund: 62, stampf: true,  akkorde: [[0, 3, 7], [10, 14, 17], [8, 12, 15], [10, 14, 17]] },
        { bpm: 150, grund: 54, stampf: true,  akkorde: [[0, 3, 7], [5, 8, 12], [8, 12, 15], [7, 11, 14]] },
        { bpm: 160, grund: 52, stampf: true,  akkorde: [[0, 3, 7], [8, 12, 15], [10, 14, 17], [0, 3, 7]] },
        { bpm: 172, grund: 48, stampf: true,  akkorde: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 11, 14]] },
        { bpm: 180, grund: 50, stampf: true,  akkorde: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [6, 10, 13]] },
    ];

    function hz(midi) {
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    // ---------- Grundbausteine ----------
    function kontext() {
        if (!ctx) {
            ctx = new (window.AudioContext || window.webkitAudioContext)();

            master = ctx.createGain();
            master.gain.value = an ? 0.6 : 0;
            master.connect(ctx.destination);

            bassFilter = ctx.createBiquadFilter();
            bassFilter.type = "lowpass";
            bassFilter.frequency.value = 900;

            rauschPuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const daten = rauschPuffer.getChannelData(0);
            for (let i = 0; i < daten.length; i++) daten[i] = Math.random() * 2 - 1;
        }
        // Browser erlauben Ton erst nach einem Klick / einer Taste
        if (ctx.state === "suspended") ctx.resume();
        return ctx;
    }

    // Ein einzelner Ton mit kurzem Ein- und Ausblenden
    function note(freq, start, dauer, typ, laut, ziel, freqEnde) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = typ;
        o.frequency.setValueAtTime(freq, start);
        if (freqEnde) o.frequency.exponentialRampToValueAtTime(freqEnde, start + dauer);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(laut, start + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
        o.connect(g);
        g.connect(ziel);
        o.start(start);
        o.stop(start + dauer + 0.05);
    }

    // Rauschen durch einen Filter (für Hi-Hat, Snare, Explosion)
    function rauschen(start, dauer, laut, filterTyp, filterFreq, ziel) {
        const quelle = ctx.createBufferSource();
        quelle.buffer = rauschPuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = filterTyp;
        filter.frequency.value = filterFreq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(laut, start);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
        quelle.connect(filter);
        filter.connect(g);
        g.connect(ziel);
        quelle.start(start);
        quelle.stop(start + dauer + 0.05);
        return filter;
    }

    function bassdrum(t) {
        note(150, t, 0.22, "sine", 0.9, musikGain, 40);
    }

    function snare(t) {
        rauschen(t, 0.16, 0.35, "bandpass", 1800, musikGain);
        note(220, t, 0.08, "triangle", 0.25, musikGain, 120);
    }

    function hihat(t, laut) {
        rauschen(t, 0.04, laut, "highpass", 7000, musikGain);
    }

    // ---------- Melodie erzeugen ----------
    // Mit einem festen Startwert, damit jedes Level immer seine eigene, gleiche Melodie hat
    function baueMelodie(nummer, lied) {
        let saat = nummer * 9301 + 49297;
        function zufall() {
            saat = (saat * 9301 + 49297) % 233280;
            return saat / 233280;
        }

        // Rhythmus für 2 Takte, wird für Takt 3 und 4 wiederholt (klingt wie ein Refrain)
        const rhythmus = [];
        for (let s = 0; s < 32; s++) {
            const wahrscheinlich = s % 4 === 0 ? 0.85 : s % 2 === 0 ? 0.55 : 0.15;
            rhythmus.push(zufall() < wahrscheinlich);
        }

        const melodie = [];
        for (let takt = 0; takt < 4; takt++) {
            const akkord = lied.akkorde[takt];
            const zeile = [];
            for (let s = 0; s < 16; s++) {
                if (rhythmus[(takt % 2) * 16 + s]) {
                    const ton = akkord[Math.floor(zufall() * 3)];
                    zeile.push(ton + 12);
                } else {
                    zeile.push(null);
                }
            }
            melodie.push(zeile);
        }
        return melodie;
    }

    // ---------- Ein Sechzehntel der Musik abspielen ----------
    function spieleSchritt(lied, melodie, s, t, schritt) {
        const takt = Math.floor(s / 16) % 4;
        const pos = s % 16;
        const akkord = lied.akkorde[takt];
        const grundton = lied.grund + akkord[0];

        // Schlagzeug
        if (lied.stampf ? pos % 4 === 0 : pos === 0 || pos === 8 || pos === 10) bassdrum(t);
        if (pos === 4 || pos === 12) snare(t);
        if (pos % 4 === 2) hihat(t, 0.12);
        else if (lied.stampf && pos % 2 === 1) hihat(t, 0.04);

        // Bass: Grundton im Achtel-Rhythmus, abwechselnd tief und hoch
        if (pos % 2 === 0) {
            const tief = pos % 4 === 0 ? -24 : -12;
            note(hz(grundton + tief), t, schritt * 1.8, "sawtooth", 0.22, bassFilter);
        }

        // Arpeggio: die Akkordtöne schnell hintereinander (glitzert im Hintergrund)
        const arpTon = lied.grund + akkord[s % 3] + (s % 6 < 3 ? 0 : 12);
        note(hz(arpTon), t, schritt * 0.9, "square", 0.035, musikGain);

        // Melodie erst nach 4 Takten Intro
        if (s >= 64) {
            const m = melodie[takt][pos];
            if (m !== null) {
                note(hz(lied.grund + m), t, schritt * 1.9, "square", 0.09, musikGain);
                note(hz(lied.grund + m + 12), t, schritt * 1.2, "triangle", 0.05, musikGain);
            }
        }
    }

    // ---------- Öffentliche Funktionen ----------
    function starteMusik(nummer) {
        kontext();
        stoppeMusik();

        musikGain = ctx.createGain();
        musikGain.gain.value = 0.5;
        musikGain.connect(master);
        bassFilter.disconnect();
        bassFilter.connect(musikGain);

        const lied = LIEDER[(nummer - 1) % LIEDER.length];
        const melodie = baueMelodie(nummer, lied);
        const schritt = 60 / lied.bpm / 4;   // Länge eines Sechzehntels in Sekunden
        let naechste = ctx.currentTime + 0.1;
        let s = 0;

        // immer ein kleines Stück im Voraus planen, damit die Musik nicht stockt
        musikTimer = setInterval(() => {
            while (naechste < ctx.currentTime + 0.15) {
                spieleSchritt(lied, melodie, s, naechste, schritt);
                naechste += schritt;
                s++;
            }
        }, 25);
    }

    function stoppeMusik() {
        clearInterval(musikTimer);
        musikTimer = null;
        if (musikGain) {
            // schnell ausblenden, auch die schon geplanten Töne
            musikGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        }
    }

    // Explosion beim Sterben
    function tod() {
        kontext();
        stoppeMusik();
        const t = ctx.currentTime;

        // Knall: Rauschen durch eine Verzerrung, das immer dumpfer wird
        const quelle = ctx.createBufferSource();
        quelle.buffer = rauschPuffer;
        const verzerrung = ctx.createWaveShaper();
        const kurve = new Float32Array(256);
        for (let i = 0; i < 256; i++) {
            const x = i / 128 - 1;
            kurve[i] = Math.tanh(x * 6);
        }
        verzerrung.curve = kurve;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(5000, t);
        filter.frequency.exponentialRampToValueAtTime(120, t + 0.6);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        quelle.connect(verzerrung);
        verzerrung.connect(filter);
        filter.connect(g);
        g.connect(master);
        quelle.start(t);
        quelle.stop(t + 0.8);

        // tiefer Bums und ein knirschender, fallender Ton
        note(130, t, 0.45, "sine", 0.8, master, 30);
        note(420, t, 0.3, "square", 0.25, master, 45);
    }

    // Kleine Melodie, wenn man das Level schafft
    function sieg() {
        kontext();
        stoppeMusik();
        const t = ctx.currentTime;
        [72, 76, 79, 84, 88].forEach((n, i) => {
            note(hz(n), t + i * 0.11, 0.35, "square", 0.15, master);
            note(hz(n - 12), t + i * 0.11, 0.35, "triangle", 0.15, master);
        });
        note(hz(91), t + 0.6, 0.9, "square", 0.12, master);
        note(hz(84), t + 0.6, 0.9, "triangle", 0.15, master);
    }

    function pad() {
        kontext();
        note(320, ctx.currentTime, 0.18, "sine", 0.4, master, 1100);
    }

    function ring() {
        kontext();
        note(900, ctx.currentTime, 0.12, "triangle", 0.35, master, 1500);
    }

    function klick() {
        kontext();
        note(660, ctx.currentTime, 0.06, "square", 0.12, master);
    }

    function start() {
        kontext();
        const t = ctx.currentTime;
        note(hz(76), t, 0.1, "square", 0.15, master);
        note(hz(83), t + 0.08, 0.2, "square", 0.15, master);
    }

    // Ton an / aus (wird gespeichert)
    function umschalten() {
        an = !an;
        localStorage.setItem("ton", an ? "an" : "aus");
        if (master) master.gain.value = an ? 0.6 : 0;
        return an;
    }

    function istAn() {
        return an;
    }

    // Sobald der Spieler etwas drückt, den Ton freischalten
    ["keydown", "mousedown", "touchstart"].forEach(art => {
        document.addEventListener(art, () => { if (ctx) ctx.resume(); }, true);
    });

    return { starteMusik, stoppeMusik, tod, sieg, pad, ring, klick, start, umschalten, istAn };
})();
