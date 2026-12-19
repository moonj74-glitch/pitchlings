// Registry of park game engines. Each module exports
// { rounds, how(variant) -> string, round(stage, r) } (see ../gameHost.js).
import starfall from './starfall.js';
import tuning from './tuning.js';
import chorus from './chorus.js';
import tempo from './tempo.js';
import meter from './meter.js';
import offbeat from './offbeat.js';
import pickup from './pickup.js';
import polyrhythm from './polyrhythm.js';
import homecoming from './homecoming.js';
import scales from './scales.js';
import modes from './modes.js';
import dynamics from './dynamics.js';
import ladder from './ladder.js';
import technique from './technique.js';

export const GAMES = { starfall, tuning, chorus, tempo, meter, offbeat, pickup, polyrhythm, homecoming, scales, modes, dynamics, ladder, technique };
