export const TILE_SIZE = 32;
export const GRID_COLS = 35; // 1120px
export const GRID_ROWS = 21; // 672px

export interface GridPoint {
  col: number;
  row: number;
}

export interface RectTiles {
  col: number;
  row: number;
  w: number;
  h: number;
}

// Desk / obstacle footprints in tile coordinates (35x21 grid)
export const BLOCKED_RECTS: RectTiles[] = [
  // Top wall & furniture against top wall
  { col: 0, row: 0, w: 35, h: 3 },
  // Left, right, bottom walls
  { col: 0, row: 0, w: 1, h: 21 },
  { col: 34, row: 0, w: 1, h: 21 },
  { col: 0, row: 20, w: 35, h: 1 },

  // Glass partition walls (with doorways left open!)
  { col: 11, row: 3, w: 1, h: 5 }, // Between Owner & PM (doorway at row 8-9)
  { col: 23, row: 3, w: 1, h: 5 }, // Between PM & Pantry (doorway at row 8-9)

  // Owner desk (col 4..7, row 6..7)
  { col: 4, row: 6, w: 4, h: 2 },
  // PM desk (col 15..18, row 6..7)
  { col: 15, row: 6, w: 4, h: 2 },
  // Pantry counter & fridge (col 26..32, row 3..4)
  { col: 26, row: 3, w: 7, h: 2 },
  // Pantry round table (col 29..31, row 7..8)
  { col: 29, row: 7, w: 3, h: 2 },

  // Frontend desk (col 4..7, row 15..16)
  { col: 4, row: 15, w: 4, h: 2 },
  // Backend desk (col 14..17, row 15..16)
  { col: 14, row: 15, w: 4, h: 2 },
  // QA desk (col 26..29, row 15..16)
  { col: 26, row: 15, w: 4, h: 2 },
  // Server Rack Corner (col 31..33, row 13..14)
  { col: 31, row: 13, w: 3, h: 2 },

  // Center Meeting Table (col 14..20, row 10..11)
  { col: 14, row: 10, w: 7, h: 2 }
];

export const SERVER_RACK_BOUNDS = {
  x: 31 * TILE_SIZE,
  y: 12.2 * TILE_SIZE,
  w: 3 * TILE_SIZE,
  h: 2.8 * TILE_SIZE
};

export interface RoleStation {
  roleId: string;
  seatTile: GridPoint;
  interactTile: GridPoint; // Where visitors stand when handing off a task
  deskTile: { col: number; row: number; w: number; h: number };
  monitorPos: { x: number; y: number };
}

export const ROLE_STATIONS: Record<string, RoleStation> = {
  owner: {
    roleId: "owner",
    seatTile: { col: 5, row: 5 },
    interactTile: { col: 5, row: 8 },
    deskTile: { col: 4, row: 6, w: 4, h: 2 },
    monitorPos: { x: 5.5 * TILE_SIZE, y: 6.35 * TILE_SIZE }
  },
  pm: {
    roleId: "pm",
    seatTile: { col: 16, row: 5 },
    interactTile: { col: 16, row: 8 },
    deskTile: { col: 15, row: 6, w: 4, h: 2 },
    monitorPos: { x: 16.5 * TILE_SIZE, y: 6.35 * TILE_SIZE }
  },
  frontend: {
    roleId: "frontend",
    seatTile: { col: 5, row: 14 },
    interactTile: { col: 5, row: 13 },
    deskTile: { col: 4, row: 15, w: 4, h: 2 },
    monitorPos: { x: 5.5 * TILE_SIZE, y: 15.35 * TILE_SIZE }
  },
  backend: {
    roleId: "backend",
    seatTile: { col: 15, row: 14 },
    interactTile: { col: 15, row: 13 },
    deskTile: { col: 14, row: 15, w: 4, h: 2 },
    monitorPos: { x: 15.5 * TILE_SIZE, y: 15.35 * TILE_SIZE }
  },
  qa: {
    roleId: "qa",
    seatTile: { col: 27, row: 14 },
    interactTile: { col: 27, row: 13 },
    deskTile: { col: 26, row: 15, w: 4, h: 2 },
    monitorPos: { x: 27.5 * TILE_SIZE, y: 15.35 * TILE_SIZE }
  }
};

export const IDLE_SPOTS: GridPoint[] = [
  { col: 27, row: 5 }, // Coffee machine
  { col: 28, row: 6 }, // Pantry chill
  { col: 31, row: 6 }, // Near fridge
  { col: 12, row: 10 }, // Meeting table left
  { col: 22, row: 10 }, // Meeting table right
  { col: 9, row: 10 } // Hallway window
];

function buildWalkableGrid(): Uint8Array {
  const grid = new Uint8Array(GRID_COLS * GRID_ROWS);
  grid.fill(1);
  for (const r of BLOCKED_RECTS) {
    for (let y = r.row; y < r.row + r.h; y++) {
      for (let x = r.col; x < r.col + r.w; x++) {
        if (x >= 0 && x < GRID_COLS && y >= 0 && y < GRID_ROWS) {
          grid[y * GRID_COLS + x] = 0;
        }
      }
    }
  }
  // Ensure every seat & interact tile is walkable
  for (const st of Object.values(ROLE_STATIONS)) {
    grid[st.seatTile.row * GRID_COLS + st.seatTile.col] = 1;
    grid[st.interactTile.row * GRID_COLS + st.interactTile.col] = 1;
  }
  return grid;
}

const WALKABLE = buildWalkableGrid();

export function tileToPixel(pt: GridPoint): { x: number; y: number } {
  return {
    x: pt.col * TILE_SIZE + TILE_SIZE / 2,
    y: pt.row * TILE_SIZE + TILE_SIZE * 0.72
  };
}

export function pixelToTile(x: number, y: number): GridPoint {
  return {
    col: Math.max(1, Math.min(GRID_COLS - 2, Math.floor(x / TILE_SIZE))),
    row: Math.max(3, Math.min(GRID_ROWS - 2, Math.floor(y / TILE_SIZE)))
  };
}

export function findPath(start: GridPoint, goal: GridPoint): GridPoint[] {
  if (start.col === goal.col && start.row === goal.row) return [];
  const key = (c: number, r: number) => r * GRID_COLS + c;
  const startK = key(start.col, start.row);
  const goalK = key(goal.col, goal.row);

  const open: number[] = [startK];
  const cameFrom = new Int32Array(GRID_COLS * GRID_ROWS).fill(-1);
  const gScore = new Float32Array(GRID_COLS * GRID_ROWS).fill(Infinity);
  const fScore = new Float32Array(GRID_COLS * GRID_ROWS).fill(Infinity);

  gScore[startK] = 0;
  fScore[startK] = Math.abs(start.col - goal.col) + Math.abs(start.row - goal.row);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestIdx]]) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    if (current === goalK) {
      const path: GridPoint[] = [];
      let cur = current;
      while (cur !== startK && cur !== -1) {
        path.push({ col: cur % GRID_COLS, row: Math.floor(cur / GRID_COLS) });
        cur = cameFrom[cur];
      }
      return path.reverse();
    }

    const cc = current % GRID_COLS;
    const cr = Math.floor(current / GRID_COLS);

    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
      const nk = key(nc, nr);
      if (nk !== goalK && WALKABLE[nk] === 0) continue;

      const tentativeG = gScore[current] + 1;
      if (tentativeG < gScore[nk]) {
        cameFrom[nk] = current;
        gScore[nk] = tentativeG;
        fScore[nk] = tentativeG + Math.abs(nc - goal.col) + Math.abs(nr - goal.row);
        if (!open.includes(nk)) open.push(nk);
      }
    }
  }
  return [];
}
