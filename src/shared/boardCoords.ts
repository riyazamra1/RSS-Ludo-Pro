import { PlayerColor } from './types';

export interface GridCoord {
  row: number;
  col: number;
}

/**
 * Classic 15x15 Ludo board outer 52-square perimeter path (clockwise).
 * Index 0 is Red's start square (6, 1).
 */
export const MAIN_TRACK: GridCoord[] = [
  // Red arm moving right toward center (0..4)
  { row: 6, col: 1 }, // 0: Red Start (SAFE)
  { row: 6, col: 2 }, // 1
  { row: 6, col: 3 }, // 2
  { row: 6, col: 4 }, // 3
  { row: 6, col: 5 }, // 4
  // Up into Green column (5..10)
  { row: 5, col: 6 }, // 5
  { row: 4, col: 6 }, // 6
  { row: 3, col: 6 }, // 7
  { row: 2, col: 6 }, // 8: Star (SAFE)
  { row: 1, col: 6 }, // 9
  { row: 0, col: 6 }, // 10
  // Across top edge (11..12)
  { row: 0, col: 7 }, // 11: Green Home Entry
  { row: 0, col: 8 }, // 12
  // Down Green start column (13..17)
  { row: 1, col: 8 }, // 13: Green Start (SAFE)
  { row: 2, col: 8 }, // 14
  { row: 3, col: 8 }, // 15
  { row: 4, col: 8 }, // 16
  { row: 5, col: 8 }, // 17
  // Right into Yellow row (18..23)
  { row: 6, col: 9 }, // 18
  { row: 6, col: 10 }, // 19
  { row: 6, col: 11 }, // 20
  { row: 6, col: 12 }, // 21: Star (SAFE)
  { row: 6, col: 13 }, // 22
  { row: 6, col: 14 }, // 23
  // Down right edge (24..25)
  { row: 7, col: 14 }, // 24: Yellow Home Entry
  { row: 8, col: 14 }, // 25
  // Left along Yellow start row (26..30)
  { row: 8, col: 13 }, // 26: Yellow Start (SAFE)
  { row: 8, col: 12 }, // 27
  { row: 8, col: 11 }, // 28
  { row: 8, col: 10 }, // 29
  { row: 8, col: 9 },  // 30
  // Down into Blue column (31..36)
  { row: 9, col: 8 },  // 31
  { row: 10, col: 8 }, // 32
  { row: 11, col: 8 }, // 33
  { row: 12, col: 8 }, // 34: Star (SAFE)
  { row: 13, col: 8 }, // 35
  { row: 14, col: 8 }, // 36
  // Across bottom edge (37..38)
  { row: 14, col: 7 }, // 37: Blue Home Entry
  { row: 14, col: 6 }, // 38
  // Up along Blue start column (39..43)
  { row: 13, col: 6 }, // 39: Blue Start (SAFE)
  { row: 12, col: 6 }, // 40
  { row: 11, col: 6 }, // 41
  { row: 10, col: 6 }, // 42
  { row: 9, col: 6 },  // 43
  // Left into Red row (44..49)
  { row: 8, col: 5 },  // 44
  { row: 8, col: 4 },  // 45
  { row: 8, col: 3 },  // 46
  { row: 8, col: 2 },  // 47: Star (SAFE)
  { row: 8, col: 1 },  // 48
  { row: 8, col: 0 },  // 49
  // Up left edge (50..51)
  { row: 7, col: 0 },  // 50: Red Home Entry
  { row: 6, col: 0 },  // 51
];

export const START_TRACK_OFFSET: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

/** Safe indices on the 52-square main track (4 start squares + 4 star squares) */
export const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

export const STAR_TRACK_INDICES = new Set<number>([8, 21, 34, 47]);

/** 5-square home stretch for each player (steps 51..55) */
export const HOME_COLUMNS: Record<PlayerColor, GridCoord[]> = {
  red: [
    { row: 7, col: 1 },
    { row: 7, col: 2 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
    { row: 7, col: 5 },
  ],
  green: [
    { row: 1, col: 7 },
    { row: 2, col: 7 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
    { row: 5, col: 7 },
  ],
  yellow: [
    { row: 7, col: 13 },
    { row: 7, col: 12 },
    { row: 7, col: 11 },
    { row: 7, col: 10 },
    { row: 7, col: 9 },
  ],
  blue: [
    { row: 13, col: 7 },
    { row: 12, col: 7 },
    { row: 11, col: 7 },
    { row: 10, col: 7 },
    { row: 9, col: 7 },
  ],
};

/** Starting yard token resting centers (normalized grid coordinates) */
export const YARD_SLOTS: Record<PlayerColor, GridCoord[]> = {
  red: [
    { row: 1.75, col: 1.75 },
    { row: 1.75, col: 3.25 },
    { row: 3.25, col: 1.75 },
    { row: 3.25, col: 3.25 },
  ],
  green: [
    { row: 1.75, col: 10.75 },
    { row: 1.75, col: 12.25 },
    { row: 3.25, col: 10.75 },
    { row: 3.25, col: 12.25 },
  ],
  yellow: [
    { row: 10.75, col: 10.75 },
    { row: 10.75, col: 12.25 },
    { row: 12.25, col: 10.75 },
    { row: 12.25, col: 12.25 },
  ],
  blue: [
    { row: 10.75, col: 1.75 },
    { row: 10.75, col: 3.25 },
    { row: 12.25, col: 1.75 },
    { row: 12.25, col: 3.25 },
  ],
};

/** Finished token resting centers inside the center home triangles (step 56) */
export const HOME_GOAL_COORDS: Record<PlayerColor, GridCoord> = {
  red: { row: 7, col: 6.18 },
  green: { row: 6.18, col: 7 },
  yellow: { row: 7, col: 7.82 },
  blue: { row: 7.82, col: 7 },
};

export function getGlobalTrackIndex(color: PlayerColor, steps: number): number | null {
  if (steps < 0 || steps > 50) return null;
  return (START_TRACK_OFFSET[color] + steps) % 52;
}

export function isSafeMainTrackIndex(trackIndex: number, safeSquaresEnabled = true): boolean {
  if (!safeSquaresEnabled) return false;
  return SAFE_TRACK_INDICES.has(trackIndex);
}

/**
 * Returns the 15x15 center coordinate (0..14) for a token given its color, tokenId, and steps.
 */
export function getTokenGridCoord(color: PlayerColor, tokenId: number, steps: number): GridCoord {
  if (steps < 0) {
    return YARD_SLOTS[color][tokenId] ?? YARD_SLOTS[color][0];
  }
  if (steps <= 50) {
    const idx = (START_TRACK_OFFSET[color] + steps) % 52;
    return MAIN_TRACK[idx];
  }
  if (steps <= 55) {
    return HOME_COLUMNS[color][steps - 51];
  }
  return HOME_GOAL_COORDS[color];
}

export function getColorsForPlayerCount(count: 2 | 3 | 4): PlayerColor[] {
  if (count === 2) return ['red', 'yellow']; // Standard diagonal 1v1 seating
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

export const COLOR_META: Record<
  PlayerColor,
  {
    name: string;
    hex: string;
    darkHex: string;
    lightTint: string;
    ringClass: string;
    bgClass: string;
    textClass: string;
    symbol: string;
  }
> = {
  red: {
    name: 'Red',
    hex: '#DC2626',
    darkHex: '#991B1B',
    lightTint: '#FEE2E2',
    ringClass: 'ring-red-600',
    bgClass: 'bg-red-600',
    textClass: 'text-red-600 dark:text-red-400',
    symbol: '▲',
  },
  green: {
    name: 'Green',
    hex: '#16A34A',
    darkHex: '#166534',
    lightTint: '#DCFCE7',
    ringClass: 'ring-emerald-600',
    bgClass: 'bg-emerald-600',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    symbol: '◆',
  },
  yellow: {
    name: 'Yellow',
    hex: '#EAB308',
    darkHex: '#A16207',
    lightTint: '#FEF3C7',
    ringClass: 'ring-amber-500',
    bgClass: 'bg-amber-500',
    textClass: 'text-amber-600 dark:text-amber-400',
    symbol: '●',
  },
  blue: {
    name: 'Blue',
    hex: '#2563EB',
    darkHex: '#1E40AF',
    lightTint: '#DBEAFE',
    ringClass: 'ring-blue-600',
    bgClass: 'bg-blue-600',
    textClass: 'text-blue-600 dark:text-blue-400',
    symbol: '■',
  },
};
