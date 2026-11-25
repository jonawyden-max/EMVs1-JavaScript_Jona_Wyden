// Level 4: Ring Rausch
//  "." = leer   "#" = Block   "^" = Stachel   "_" = gelbes Sprungpad   "o" = gelber Sprungring
//  Sprungring: in der Luft drücken, während man ihn berührt -> nochmals springen!
//  Die unterste Zeile eines Teils liegt auf dem Boden.
const LEVEL = [
    // Teil 1: Anlauf
    [
        "...............^^........^^^........",
    ],
    // Teil 2: Erster Sprungring über eine lange Stachelreihe
    [
        "......o.......",
        "...^^^^^^^^...",
    ],
    // Teil 3: Mit dem Ring auf die Plattform
    [
        "......o..#####......",
        "..^^^^^^^^^^^^^^^...",
    ],
    // Teil 4: Ring-Kette
    [
        "..............o...o...o......",
        "..........o..................",
        "......^^^^^^^^^^^^^^^^^^.....",
    ],
    // Teil 5: Blöcke
    [
        "..........##.........",
        "....#.....##^^^..#...",
    ],
    // Teil 6: Ring nach einem Block
    [
        "..........o.........",
        ".....#..............",
        "...###^^^^^^^^^.....",
    ],
    // Teil 7: Schluss
    [
        "......................o..........",
        "....^^^.....^^.....^^^^^^^.......",
    ],
];
