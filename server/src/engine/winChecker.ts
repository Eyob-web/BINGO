// server/src/engine/winChecker.ts

/**
 * Grid bit representation (25 bits):
 *  0  1  2  3  4   (Row 0)
 *  5  6  7  8  9   (Row 1)
 * 10 11 12 13 14   (Row 2 - bit 12 is FREE space)
 * 15 16 17 18 19   (Row 3)
 * 20 21 22 23 24   (Row 4)
 *
 * Bit 24 is top-left (r=0, c=0), Bit 0 is bottom-right (r=4, c=4)
 */

export const WINNING_MASKS = {
    // 5 Rows
    ROW_0: 0b11111 << 20,
    ROW_1: 0b11111 << 15,
    ROW_2: 0b11111 << 10,
    ROW_3: 0b11111 << 5,
    ROW_4: 0b11111 << 0,
  
    // 5 Columns
    COL_0: 0b10000_10000_10000_10000_10000,
    COL_1: 0b01000_01000_01000_01000_01000,
    COL_2: 0b00100_00100_00100_00100_00100,
    COL_3: 0b00010_00010_00010_00010_00010,
    COL_4: 0b00001_00001_00001_00001_00001,
  
    // 2 Diagonals
    DIAG_MAIN: 0b10000_01000_00100_00010_00001, // Top-left to bottom-right
    DIAG_ANTI: 0b00001_00010_00100_01000_10000, // Top-right to bottom-left
  
    // 4 Corners
    FOUR_CORNERS: 0b10001_00000_00000_00000_10001,
  
    // Full Card / Coverall
    COVERALL: 0b11111_11111_11111_11111_11111,
  };
  
  // All standard line and corner patterns that count as a win in our game
  export const STANDARD_WIN_PATTERNS: { name: string; mask: number }[] = [
    { name: 'Row 1', mask: WINNING_MASKS.ROW_0 },
    { name: 'Row 2', mask: WINNING_MASKS.ROW_1 },
    { name: 'Row 3', mask: WINNING_MASKS.ROW_2 },
    { name: 'Row 4', mask: WINNING_MASKS.ROW_3 },
    { name: 'Row 5', mask: WINNING_MASKS.ROW_4 },
    { name: 'Column B', mask: WINNING_MASKS.COL_0 },
    { name: 'Column I', mask: WINNING_MASKS.COL_1 },
    { name: 'Column N', mask: WINNING_MASKS.COL_2 },
    { name: 'Column G', mask: WINNING_MASKS.COL_3 },
    { name: 'Column O', mask: WINNING_MASKS.COL_4 },
    { name: 'Main Diagonal', mask: WINNING_MASKS.DIAG_MAIN },
    { name: 'Anti Diagonal', mask: WINNING_MASKS.DIAG_ANTI },
    { name: 'Four Corners', mask: WINNING_MASKS.FOUR_CORNERS },
  ];
  
  /**
   * Computes a 25-bit integer representing all matched numbers on this card.
   * Bit is 1 if the number was drawn (or is the center FREE space).
   */
  export function computeCardBitmask(grid: number[][], drawnNumbersSet: Set<number>): number {
    let mask = 0;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const bitIndex = 24 - (r * 5 + c);
        const val = grid[r][c];
  
        // 0 is the center FREE space (always marked)
        if (val === 0 || drawnNumbersSet.has(val)) {
          mask |= 1 << bitIndex;
        }
      }
    }
    return mask;
  }
  
  /**
   * Evaluates whether a card bitmask satisfies any winning condition.
   * Returns the winning pattern name if won, or null if not won.
   */
  export function evaluateWin(mask: number): string | null {
    for (let i = 0; i < STANDARD_WIN_PATTERNS.length; i++) {
      const pattern = STANDARD_WIN_PATTERNS[i];
      if ((mask & pattern.mask) === pattern.mask) {
        return pattern.name;
      }
    }
    return null;
  }