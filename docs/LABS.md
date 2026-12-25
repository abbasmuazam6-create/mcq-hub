# Virtual laboratories

The first priority of Topper Hub. Students walk or fly inside a 3D world with a joystick, like in a game, and learn by doing.

## Two kinds of lab

| Kind | What the student does | Examples |
| --- | --- | --- |
| Tour | Goes inside a model, finds its parts, answers a question at each stop | Animal cell (ready), human heart, eye, atom, volcano |
| Experiment | Walks to a bench, changes one thing, measures, records, plots a graph, writes a result | Pendulum (ready), circuits, titration |

Every lab has a goal, an arrow to the next place, short text, questions and a score. Experiments use the real equations, and the student takes the readings.

## Ready

| Lab | Subject | Contents |
| --- | --- | --- |
| Inside the animal cell | Biology | 9 parts, flight into the nucleus through a pore, 9 questions |
| Simple pendulum | Physics | Walk-in room, length, angle, mass, 4 places, stopwatch, table, graph, value of g, 3 questions |

## Proposed order

| # | Lab | Subject | Kind |
| --- | --- | --- | --- |
| 1 | Human heart: travel with the blood through the four chambers | Biology | Tour |
| 2 | Electric circuits: Ohm's law, series and parallel | Physics | Experiment |
| 3 | Acid and base titration, with indicator and burette | Chemistry | Experiment |
| 4 | Atom and orbitals: from a whole atom to the nucleus | Chemistry | Tour |
| 5 | Lenses and mirrors on an optical bench | Physics | Experiment |
| 6 | Human eye | Biology | Tour |
| 7 | Plant cell and photosynthesis inside a chloroplast | Biology | Tour |
| 8 | Projectile motion on a field | Physics | Experiment |
| 9 | Flame tests and salt analysis | Chemistry | Experiment |
| 10 | DNA: walk along the double helix, replication | Biology | Tour |
| 11 | Geometry solids: walk around and cut them open | Mathematics | Tour |
| 12 | Solar system and phases of the Moon | Earth science | Tour |

## How it is built

- `public/labs/engine.js`: walking, flying, joystick, collisions, quality. Shared by all labs.
- `public/labs/ui.js`: goal, arrow, cards, questions, panels.
- `public/labs/catalog.js`: the list. A new lab is one line here and one file.
- `public/lab.html?id=...`: opens a lab on the website.
- `node tools/build-app-labs.mjs`: packs all labs into one file for the Android app (`assets/labs/labs.html`), so they work without internet. Run it after every change to a lab, and add new labs to `lab_catalog.dart` with a cover picture.
- 3D library: three.js 0.170.0, free (MIT licence), stored in `public/labs/vendor`.
- Models are made in code, so there are no licences to buy and downloads stay small.
- Results: `users/{uid}/labs/{labId}` with the best score.

## Rules

- A teacher checks the text and questions of each lab before it is announced.
- Must run on a low-cost phone. The engine lowers the picture quality by itself when a phone is slow.
- Say so when sizes or times are not to scale.
