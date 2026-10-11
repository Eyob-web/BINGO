// server/src/engine/economyEngine.ts

export interface PoolCalculationResult {
    totalGross: number;      // Total entry fees collected
    houseRakeAmount: number; // House fee kept by the platform
    netPrizePool: number;    // Total pool left for winners
    payoutPerWinner: number; // Each winner's share (floor rounded)
    remainder: number;       // Remainder goes back to house pool
  }
  
  /**
   * Calculates net prize pool and winner split payout
   * @param totalCardsSold Number of active cards purchased in the round
   * @param stakeAmount Price per card (e.g. 10 ETB)
   * @param rakePercent Platform commission (e.g. 10 for 10%)
   * @param winnerCount Number of players who got Bingo simultaneously
   */
  export function calculateSplitPot(
    totalCardsSold: number,
    stakeAmount: number,
    rakePercent: number = 10,
    winnerCount: number = 1
  ): PoolCalculationResult {
    if (winnerCount <= 0) {
      throw new Error('Winner count must be at least 1');
    }
  
    const totalGross = totalCardsSold * stakeAmount;
    // Calculate rake rounded to 2 decimals
    const houseRakeAmount = Math.round((totalGross * (rakePercent / 100)) * 100) / 100;
    const netPrizePool = Math.round((totalGross - houseRakeAmount) * 100) / 100;
  
    // Split equally among winners, rounding down to prevent overpayment
    const payoutPerWinner = Math.floor((netPrizePool / winnerCount) * 100) / 100;
    const totalPaidOut = payoutPerWinner * winnerCount;
    const remainder = Math.round((netPrizePool - totalPaidOut) * 100) / 100;
  
    return {
      totalGross,
      houseRakeAmount: houseRakeAmount + remainder, // House absorbs the remainder
      netPrizePool,
      payoutPerWinner,
      remainder,
    };
  }