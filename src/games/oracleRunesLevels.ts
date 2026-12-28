export type MoveAction = 'L' | 'R' | 'G' | 'F' | 'FL' | 'FR' | 'GL' | 'GR';

export interface OracleLevel {
  id: string; // 'A' .. 'H'
  titleEn: string;
  titleAr: string;
  grid: string[]; // 16 cols x 10 rows
  solution: string; // Pre-verified optimal move string ('L' | 'R' | 'G')
}

/**
 * Tile legend:
 * '#' = Fluted golden stone wall
 * '.' = Cavern air
 * 'M' = Movable violet marble block (affected by gravity)
 * 'B' = Blue rune gate block (solid when gateOpen=false, vanishes when gateOpen=true)
 * 'b' = Inverted blue rune gate block (vanishes when gateOpen=false, solid when gateOpen=true)
 * 'S' = Rune wall switch (toggles gateOpen when stepped onto or toggled with Grab)
 * 'E' = Exit doorway
 * 'P' = Player (Marcus Flavius) start position
 */
export const ORACLE_LEVELS: OracleLevel[] = [
  // A — Classic Chamber A modeled directly after the original Soleau opening puzzle!
  {
    id: 'A',
    titleEn: 'The First Gate',
    titleAr: 'البوابة الأولى',
    solution: 'RRRGRRGRLGLLRGRLGRGRGLLGRGLLLGRRGLLLGRGLGLLLLLRRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#...#.......M..#',
      '#...#....M..B..#',
      '#S..#P..MM..B..#',
      '###B########B###',
      '#............E.#',
      '################',
    ],
  },
  // B — Twin Bridges: climb over the pillar to hit S, unlocking the tunnel straight to Exit E
  {
    id: 'B',
    titleEn: 'Twin Bridges',
    titleAr: 'الجسر المزدوج',
    solution: 'RRRRRGRRGRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#...#.....#...E#',
      '#P.MM..M..#S.b##',
      '######B###B#####',
      '#..#...........#',
      '################',
    ],
  },
  // C — High Sanctuary: build marble steps to climb over the wall, hit S, bridge opens to E
  {
    id: 'C',
    titleEn: 'High Sanctuary',
    titleAr: 'المحراب العالي',
    solution: 'RRRRRGLGRRRRLGLLGLLL',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..E...........#',
      '####bb.........#',
      '#......M...#...#',
      '#P.MM.MM...#.S.#',
      '###B######B#####',
      '#..............#',
      '################',
    ],
  },
  // D — Marble Stair: classic pure marble-stacking ziggurat climb to the summit doorway
  {
    id: 'D',
    titleEn: 'Marble Stair',
    titleAr: 'درج الملوك',
    solution: 'RRGRRRRRRGLLLGRRRGRRRR',
    grid: [
      '################',
      '#..............#',
      '#............E.#',
      '#...........####',
      '#..........##..#',
      '#........#.##..#',
      '#P..MM..MM.#...#',
      '################',
      '#..............#',
      '################',
    ],
  },
  // E — Twin Pits: build stairs over the left wall to hit S and open the deep vault
  {
    id: 'E',
    titleEn: 'Twin Pits',
    titleAr: 'الحفرتان الزرقاوان',
    solution: 'RRRGLLGRGLGRRGLGLLLLLLRRRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#...#..........#',
      '#...#....M..#..#',
      '#S..#P..MM..B..#',
      '###B####B###B###',
      '#.............E#',
      '################',
    ],
  },
  // F — Falling Marble: cross the barrier, flip S to release the hanging marble & drop into the crypt
  {
    id: 'F',
    titleEn: 'Falling Marble',
    titleAr: 'الرخام الساقط',
    solution: 'RRRGLLGRGLGRRGLGLLLLLLRRRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..........M...#',
      '#...#......B...#',
      '#...#....M.B...#',
      '#S..#P..MM.B...#',
      '###B############',
      '#.............E#',
      '################',
    ],
  },
  // G — Rune Switchback: flip S to materialize the upper bridge across to the hidden sanctuary
  {
    id: 'G',
    titleEn: 'Rune Switchback',
    titleAr: 'مفترق الرموز',
    solution: 'RRRRRRGRLGRRRLGLLLLGLL',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..E...........#',
      '####bb.........#',
      '#....#..M...#..#',
      '#P.MM..MM...#.S#',
      '###B####B###B###',
      '#..............#',
      '################',
    ],
  },
  // H — Grand Chamber of the Oracle: final trial combining 3-high pillar, blue gates, and crypt vault!
  {
    id: 'H',
    titleEn: 'Oracle Chamber',
    titleAr: 'قاعة العرافة',
    solution: 'RRRGRGLLLRGRRGRGLLLLGRRRGLLGRGLLGLLLLLRRRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#...#......M...#',
      '#...#....M.B..##',
      '#S..#P..MM.B..##',
      '###B#######B####',
      '#.............E#',
      '################',
    ],
  },
  // I — Sky Ledge
  {
    id: 'I',
    titleEn: 'Sky Ledge',
    titleAr: 'الشرفة المعلّقة',
    solution: 'RGRRRRRRGRLGRGRRRR',
    grid: [
      '################',
      '#..............#',
      '#............E.#',
      '#...........####',
      '#..........##..#',
      '#..........#...#',
      '#P.MM..M..M#...#',
      '################',
      '#..............#',
      '################',
    ],
  },
  // J — Split Vault
  {
    id: 'J',
    titleEn: 'Split Vault',
    titleAr: 'القبو المنقسم',
    solution: 'RGRRRGRLGRRRGRRRRRLLLLLLLLLLLL',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#......#..M....#',
      '#P.MM..#..M..S.#',
      '####B######B####',
      '#E.............#',
      '################',
    ],
  },
  // K — Mirror Steps
  {
    id: 'K',
    titleEn: 'Mirror Steps',
    titleAr: 'درج المرآة',
    solution: 'RGRLGRGRGLLGRGRRRRGRRLGLRGLLLGLL',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..E...........#',
      '####bb.........#',
      '#.....#....#...#',
      '#P.MM.#.MM.#.S.#',
      '######B####B####',
      '#..............#',
      '################',
    ],
  },
  // L — Sunken Crypt
  {
    id: 'L',
    titleEn: 'Sunken Crypt',
    titleAr: 'السرداب الغارق',
    solution: 'RRGLGLRGRLGRGRLGLLLLLRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..#.......#...#',
      '#..#...M...#...#',
      '#S.#P.MM..M#...#',
      '##B#########B###',
      '#..B........E..#',
      '################',
    ],
  },
  // M — Twin Towers
  {
    id: 'M',
    titleEn: 'Twin Towers',
    titleAr: 'البرجان التوأمان',
    solution: 'RRRRRGRRRGRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#...........E..#',
      '#..........###.#',
      '#...#......###.#',
      '#P.M#..M.MM###.#',
      '################',
      '#..............#',
      '################',
    ],
  },
  // N — Rune Bridge
  {
    id: 'N',
    titleEn: 'Rune Bridge',
    titleAr: 'جسر الرموز',
    solution: 'RGRRRGRRRGRRLGLLLLGRRRRRGLGRGRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#............E.#',
      '#........bbb####',
      '#......#.......#',
      '#P.MM..#.MM..S.#',
      '#######B###B####',
      '#..............#',
      '################',
    ],
  },
  // O — High Arch
  {
    id: 'O',
    titleEn: 'High Arch',
    titleAr: 'القوس الشاهق',
    solution: 'RRRRRLGLRGRRRRGRLGRRRLGRRLGLLLLLLLLL',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..E...........#',
      '####bbb........#',
      '#......#..M....#',
      '#P.MM..#.MM..S.#',
      '#######B###B####',
      '#..............#',
      '################',
    ],
  },
  // P — Cascade Drop
  {
    id: 'P',
    titleEn: 'Cascade Drop',
    titleAr: 'شلال الرخام',
    solution: 'RRGLGLRGRLGRGRLGLLLLLLRRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#.........M....#',
      '#.........B....#',
      '#...#.....B..M.#',
      '#...#...M.B..B.#',
      '#S..#P.MM.B..B.#',
      '###B########B###',
      '#............E.#',
      '################',
    ],
  },
  // Q — Hidden Alcove
  {
    id: 'Q',
    titleEn: 'Hidden Alcove',
    titleAr: 'الكوة المخفية',
    solution: 'RRGLGLLLLLRRRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#...#...M.....E#',
      '#S.M#P.MM..Bbbb#',
      '################',
      '#..............#',
      '################',
    ],
  },
  // R — Column Maze
  {
    id: 'R',
    titleEn: 'Column Maze',
    titleAr: 'متاهة الأعمدة',
    solution: 'RRRRRRRRGRRGLLGRRGRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#.............E#',
      '#............###',
      '#..#..#......###',
      '#PM#.M#.M.MM.###',
      '################',
      '#..............#',
      '################',
    ],
  },
  // S — Gatekeeper
  {
    id: 'S',
    titleEn: 'Gatekeeper',
    titleAr: 'حارس البوابة',
    solution: 'RGRLGRGRGRRRRGRLGRGLLLGLLL',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..E...........#',
      '#####bb........#',
      '#.....#........#',
      '#P.MM.#..MM..S.#',
      '######B####B####',
      '#..............#',
      '################',
    ],
  },
  // T — Citadel Wall
  {
    id: 'T',
    titleEn: 'Citadel Wall',
    titleAr: 'سور القلعة',
    solution: 'RRGLGLRGRLGRGRLGLLLLLLLLRRRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#.....#........#',
      '#.....#...M....#',
      '#S....#P.MM..M.#',
      '###B#######B####',
      '#.............E#',
      '################',
    ],
  },
  // U — Upper Gallery
  {
    id: 'U',
    titleEn: 'Upper Gallery',
    titleAr: 'الرواق العلوي',
    solution: 'RRRRRRGRRRGLGLRGLGRRGRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#...........E..#',
      '#.......bbb####',
      '#....#..M......#',
      '#P.MM#.MM...M.S#',
      '#####B#####B####',
      '#..............#',
      '################',
    ].map((r) => (r.length === 15 ? r.replace('bbb####', 'bbbb####') : r)),
  },
  // V — Double Lock
  {
    id: 'V',
    titleEn: 'Double Lock',
    titleAr: 'القفل المزدوج',
    solution: 'RRGRRGRLGRGRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..#.......#...#',
      '#..#...M...B...#',
      '#S.#P.MM..MB..E#',
      '##B#######B#####',
      '#..............#',
      '################',
    ],
  },
  // W — Ziggurat Peak
  {
    id: 'W',
    titleEn: 'Ziggurat Peak',
    titleAr: 'قمة الزقورة',
    solution: 'RGRRRRRRRGLLLRGRRGRRRR',
    grid: [
      '################',
      '#..............#',
      '#............E.#',
      '#...........####',
      '#..........##..#',
      '#....#.....#...#',
      '#P.MM#..MM.#...#',
      '################',
      '#..............#',
      '################',
    ],
  },
  // X — Phantom Floor
  {
    id: 'X',
    titleEn: 'Phantom Floor',
    titleAr: 'الأرضية الوهمية',
    solution: 'RRGRRGRRRRRRRRGLLGRRLLLLGLLLLLL',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..E...........#',
      '####bbb........#',
      '#......#...M...#',
      '#P..MM.#..MM.S.#',
      '#######B###B####',
      '#..............#',
      '################',
    ],
  },
  // Y — Deep Sanctum
  {
    id: 'Y',
    titleEn: 'Deep Sanctum',
    titleAr: 'المعبد العميق',
    solution: 'RRGLGLRGRLGRGRLGLLLLLLRRRRRRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#...#..........#',
      '#...#...M..#...#',
      '#S..#P.MM..B..M#',
      '###B########B###',
      '#...........E..#',
      '################',
    ],
  },
  // Z — Throne of Runes (Grand Finale!)
  {
    id: 'Z',
    titleEn: 'Throne of Runes',
    titleAr: 'عرش الرموز',
    solution: 'RRGLGLLLLLRRRRRRLGRGRRRRRR',
    grid: [
      '################',
      '#..............#',
      '#..............#',
      '#...........BE.#',
      '#........bbb####',
      '#...#...M......#',
      '#S.M#P.MM..M...#',
      '################',
      '#..............#',
      '################',
    ],
  },
];

export interface SimState {
  px: number;
  py: number;
  dir: -1 | 1;
  carrying: boolean;
  gateOpen: boolean;
  marbles: number[]; // sorted packed ints: y * 16 + x
}

export interface StaticBoard {
  width: number;
  height: number;
  cells: string[]; // '#','B','b','S','E','.'
  switches: Set<number>;
  exitPos: number;
  initial: SimState;
}

export function pack(x: number, y: number): number {
  return y * 16 + x;
}

export function unpackX(p: number): number {
  return p % 16;
}

export function unpackY(p: number): number {
  return Math.floor(p / 16);
}

export function parseLevel(level: OracleLevel): StaticBoard {
  const height = level.grid.length;
  const width = level.grid[0].length;
  const cells: string[] = [];
  const switches = new Set<number>();
  const marbles: number[] = [];
  let px = 1;
  let py = 1;
  let exitPos = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = level.grid[y][x];
      const idx = pack(x, y);
      if (ch === 'M') {
        marbles.push(idx);
        cells.push('.');
      } else if (ch === 'P') {
        px = x;
        py = y;
        cells.push('.');
      } else if (ch === 'S') {
        switches.add(idx);
        cells.push('S');
      } else if (ch === 'E') {
        exitPos = idx;
        cells.push('E');
      } else {
        cells.push(ch);
      }
    }
  }

  marbles.sort((a, b) => a - b);

  return {
    width,
    height,
    cells,
    switches,
    exitPos,
    initial: {
      px,
      py,
      dir: 1,
      carrying: false,
      gateOpen: false,
      marbles,
    },
  };
}

export function isSolid(
  board: StaticBoard,
  marblesSet: Set<number>,
  gateOpen: boolean,
  x: number,
  y: number
): boolean {
  if (x < 0 || x >= board.width || y < 0 || y >= board.height) return true;
  const idx = pack(x, y);
  const c = board.cells[idx];
  if (c === '#') return true;
  if (c === 'B') return !gateOpen;
  if (c === 'b') return gateOpen;
  if (marblesSet.has(idx)) return true;
  return false;
}

export function applyMarbleGravity(board: StaticBoard, marbles: number[], gateOpen: boolean): number[] {
  const mSet = new Set(marbles);
  let moved = true;
  while (moved) {
    moved = false;
    const list = Array.from(mSet).sort((a, b) => unpackY(b) - unpackY(a));
    for (const p of list) {
      const x = unpackX(p);
      const y = unpackY(p);
      if (y + 1 < board.height && !isSolid(board, mSet, gateOpen, x, y + 1)) {
        mSet.delete(p);
        mSet.add(pack(x, y + 1));
        moved = true;
      }
    }
  }
  return Array.from(mSet).sort((a, b) => a - b);
}

export function applyPlayerGravity(
  board: StaticBoard,
  marblesSet: Set<number>,
  gateOpen: boolean,
  px: number,
  py: number
): number {
  let y = py;
  while (y + 1 < board.height && !isSolid(board, marblesSet, gateOpen, px, y + 1)) {
    y += 1;
  }
  return y;
}

export function canLiftAt(board: StaticBoard, state: SimState, targetX: number): boolean {
  if (state.carrying) return false;
  if (Math.abs(targetX - state.px) !== 1) return false;
  const mSet = new Set(state.marbles);
  const frontIdx = pack(targetX, state.py);
  return (
    mSet.has(frontIdx) &&
    !isSolid(board, mSet, state.gateOpen, targetX, state.py - 1) &&
    !isSolid(board, mSet, state.gateOpen, state.px, state.py - 1)
  );
}

/**
 * Returns the exact [x, y] cell where the currently carried marble will land if dropped now,
 * or null if the drop cell in front of Marcus is blocked.
 */
export function getDropPreviewPos(board: StaticBoard, state: SimState): [number, number] | null {
  if (!state.carrying) return null;
  const fx = state.px + state.dir;
  const startY = state.py - 1;
  const mSet = new Set(state.marbles);
  if (isSolid(board, mSet, state.gateOpen, fx, startY)) return null;
  let y = startY;
  while (y + 1 < board.height && !isSolid(board, mSet, state.gateOpen, fx, y + 1)) {
    y += 1;
  }
  return [fx, y];
}

export interface StepResult {
  state: SimState;
  changed: boolean;
  won: boolean;
  toggledSwitch: boolean;
  pickedUp: boolean;
  dropped: boolean;
  climbed: boolean;
  fell: boolean;
  turned: boolean;
}

export function stepSimulation(board: StaticBoard, state: SimState, action: MoveAction): StepResult {
  let { px, py, dir, carrying, gateOpen } = state;
  let marbles = state.marbles.slice();
  const prevKey = stateKey(state);
  let toggledSwitch = false;
  let pickedUp = false;
  let dropped = false;
  let climbed = false;
  let fell = false;
  let turned = false;

  const startPos = pack(px, py);

  if (action === 'F' || action === 'FL' || action === 'FR') {
    const targetDir: -1 | 1 = action === 'F' ? (dir === 1 ? -1 : 1) : action === 'FL' ? -1 : 1;
    if (targetDir !== dir) {
      dir = targetDir;
      turned = true;
    }
  } else if (action === 'L' || action === 'R') {
    const newDir: -1 | 1 = action === 'L' ? -1 : 1;
    dir = newDir;
    const mSet = new Set(marbles);
    const nx = px + newDir;

    if (!isSolid(board, mSet, gateOpen, nx, py)) {
      if (!carrying || !isSolid(board, mSet, gateOpen, nx, py - 1)) {
        px = nx;
        const newY = applyPlayerGravity(board, mSet, gateOpen, px, py);
        if (newY > py) fell = true;
        py = newY;
      }
    } else if (!isSolid(board, mSet, gateOpen, nx, py - 1) && !isSolid(board, mSet, gateOpen, px, py - 1)) {
      if (!carrying || (!isSolid(board, mSet, gateOpen, nx, py - 2) && !isSolid(board, mSet, gateOpen, px, py - 2))) {
        px = nx;
        py = py - 1;
        climbed = true;
      }
    }

    const endPos = pack(px, py);
    if (endPos !== startPos && board.switches.has(endPos)) {
      gateOpen = !gateOpen;
      toggledSwitch = true;
      marbles = applyMarbleGravity(board, marbles, gateOpen);
      const afterSet = new Set(marbles);
      const afterY = applyPlayerGravity(board, afterSet, gateOpen, px, py);
      if (afterY > py) fell = true;
      py = afterY;
    }
  } else if (action === 'G' || action === 'GL' || action === 'GR') {
    if (action === 'GL' && dir !== -1) {
      dir = -1;
      turned = true;
    } else if (action === 'GR' && dir !== 1) {
      dir = 1;
      turned = true;
    }
    const mSet = new Set(marbles);
    if (!carrying) {
      const fx = px + dir;
      const frontIdx = pack(fx, py);
      const canLiftFront =
        mSet.has(frontIdx) &&
        !isSolid(board, mSet, gateOpen, fx, py - 1) &&
        !isSolid(board, mSet, gateOpen, px, py - 1);

      if (canLiftFront) {
        mSet.delete(frontIdx);
        marbles = Array.from(mSet).sort((a, b) => a - b);
        carrying = true;
        pickedUp = true;
      } else if (action === 'G' && board.switches.has(pack(px, py))) {
        gateOpen = !gateOpen;
        toggledSwitch = true;
        marbles = applyMarbleGravity(board, marbles, gateOpen);
        const afterSet = new Set(marbles);
        const afterY = applyPlayerGravity(board, afterSet, gateOpen, px, py);
        if (afterY > py) fell = true;
        py = afterY;
      }
    } else {
      const fx = px + dir;
      if (!isSolid(board, mSet, gateOpen, fx, py - 1)) {
        mSet.add(pack(fx, py - 1));
        carrying = false;
        dropped = true;
        marbles = applyMarbleGravity(board, Array.from(mSet), gateOpen);
        const afterSet = new Set(marbles);
        const afterY = applyPlayerGravity(board, afterSet, gateOpen, px, py);
        if (afterY > py) fell = true;
        py = afterY;
      }
    }
  }

  const nextState: SimState = { px, py, dir, carrying, gateOpen, marbles };
  const won = pack(px, py) === board.exitPos;
  return {
    state: nextState,
    changed: stateKey(nextState) !== prevKey,
    won,
    toggledSwitch,
    pickedUp,
    dropped,
    climbed,
    fell,
    turned,
  };
}

export function stateKey(s: SimState): string {
  return `${s.px},${s.py},${s.dir},${s.carrying ? 1 : 0},${s.gateOpen ? 1 : 0}|${s.marbles.join('.')}`;
}

/**
 * Built-in BFS solver for Oracle of Runes.
 * Guarantees an optimal shortest move sequence for the Solution playback (unlocked after 10 attempts).
 */
export function solveOracleLevel(board: StaticBoard, maxStates = 180000): MoveAction[] | null {
  const start = board.initial;
  if (pack(start.px, start.py) === board.exitPos) return [];

  const visited = new Set<string>();
  visited.add(stateKey(start));

  const states: SimState[] = [start];
  const parent: number[] = [-1];
  const moveFrom: (MoveAction | null)[] = [null];

  const actions: MoveAction[] = ['L', 'R', 'G'];
  let head = 0;

  while (head < states.length && states.length < maxStates) {
    const cur = states[head];
    for (const act of actions) {
      const res = stepSimulation(board, cur, act);
      if (!res.changed) continue;
      if (res.won) {
        const path: MoveAction[] = [act];
        let idx = head;
        while (idx > 0) {
          const m = moveFrom[idx];
          if (m) path.push(m);
          idx = parent[idx];
        }
        return path.reverse();
      }
      const k = stateKey(res.state);
      if (!visited.has(k)) {
        visited.add(k);
        states.push(res.state);
        parent.push(head);
        moveFrom.push(act);
      }
    }
    head += 1;
  }

  return null;
}
