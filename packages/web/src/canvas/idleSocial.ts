import type { GridPoint } from "./pathfinding";
import type { FacingDir } from "./pixelSprites";

export interface SocialPairSpot {
  name: string;
  spotA: GridPoint;
  facingA: FacingDir;
  spotB: GridPoint;
  facingB: FacingDir;
  withCoffee: boolean;
}

export const SOCIAL_PAIR_SPOTS: SocialPairSpot[] = [
  {
    name: "pantry",
    spotA: { col: 27, row: 6 },
    facingA: "right",
    spotB: { col: 28, row: 6 },
    facingB: "left",
    withCoffee: true
  },
  {
    name: "meeting-north",
    spotA: { col: 16, row: 9 },
    facingA: "right",
    spotB: { col: 17, row: 9 },
    facingB: "left",
    withCoffee: false
  },
  {
    name: "meeting-south",
    spotA: { col: 16, row: 12 },
    facingA: "right",
    spotB: { col: 17, row: 12 },
    facingB: "left",
    withCoffee: false
  }
];

export const SERVER_CHECK_SPOT = {
  tile: { col: 30, row: 14 } as GridPoint,
  facing: "right" as FacingDir,
  lines: [
    "Cek LED server rack aman...",
    "Bridge 4173 & WS stabil!",
    "Nol proses yatim di server."
  ]
};

interface BanterPair {
  a: string;
  b: string;
}

const ROLE_BANTER: Record<string, BanterPair[]> = {
  "backend+frontend": [
    { a: "Kontrak API barunya aman?", b: "Aman! Tinggal ngopi dulu." },
    { a: "Canvas 60 FPS lancar banget!", b: "Mantap, WS juga sub-10ms." }
  ],
  "owner+pm": [
    { a: "Roadmap sprint aman terkendali?", b: "Siap, semua P0 sudah hijau!" },
    { a: "Token kita tetap hemat kan?", b: "0 token saat mode observer!" }
  ],
  "frontend+qa": [
    { a: "Nanti cek UI mode malam ya!", b: "Siap, aku test kontrasnya." },
    { a: "Animasi jalannya udah mulus?", b: "Mulus! Nggak tabrak meja." }
  ],
  "backend+qa": [
    { a: "Test redaksi secret lulus semua?", b: "Lulus 100%, nol kebocoran!" },
    { a: "Hook fail-open masih < 100ms?", b: "Baru dicek, 69ms aman!" }
  ],
  "pm+qa": [
    { a: "Ada bug blocker hari ini?", b: "Nihil! Semua test case hijau." },
    { a: "Siap demo ke Founder?", b: "Siap, kantornya udah hidup!" }
  ]
};

const GENERIC_BANTER: BanterPair[] = [
  { a: "Kopi pantry enak hari ini!", b: "Bener, pas buat lanjut ngoding." },
  { a: "Menunggu tugas baru dari agy...", b: "Siap gerak kapan aja!" },
  { a: "Suasana kantornya cozy ya.", b: "Apalagi pas pindah mode malam!" }
];

export function pickBanter(roleA: string, roleB: string): BanterPair {
  const key = [roleA, roleB].sort().join("+");
  const pool = ROLE_BANTER[key] ?? GENERIC_BANTER;
  const choice = pool[Math.floor(Math.random() * pool.length)];
  // Match order if sorted key swapped roleA and roleB
  if (roleA <= roleB) return choice;
  return { a: choice.b, b: choice.a };
}

export function pickServerCheckLine(): string {
  const lines = SERVER_CHECK_SPOT.lines;
  return lines[Math.floor(Math.random() * lines.length)];
}
