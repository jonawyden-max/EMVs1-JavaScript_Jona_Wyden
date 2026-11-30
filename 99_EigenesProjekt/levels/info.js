// Übersicht über alle Levels (wird von der Levelauswahl und den Levelseiten benutzt)
//   name          = Name des Levels
//   schwierigkeit = Text, der in der Auswahl angezeigt wird
//   farbe         = Farbton (0-360) vom Hintergrund
//   tempo         = 1 = normal, 1.2 = 20 % schneller
const LEVEL_INFOS = [
    { name: "Erster Sprung", schwierigkeit: "Leicht",      farbe: 215, tempo: 1.0  },
    { name: "Blockland",     schwierigkeit: "Normal",      farbe: 130, tempo: 1.0  },
    { name: "Pad Paradies",  schwierigkeit: "Normal",      farbe: 25,  tempo: 1.0  },
    { name: "Ring Rausch",   schwierigkeit: "Schwer",      farbe: 280, tempo: 1.0  },
    { name: "Nachtflug",     schwierigkeit: "Sehr schwer", farbe: 235, tempo: 1.15 },
    { name: "Endgegner",     schwierigkeit: "Extrem",      farbe: 0,   tempo: 1.25 },
    // wartenAufStart: das Level beginnt erst, wenn man springt (Geheimnis: einfach gedrückt halten!)
    { name: "Unmöglich?",    schwierigkeit: "Unmöglich",   farbe: 300, tempo: 1.1, wartenAufStart: true },
];
