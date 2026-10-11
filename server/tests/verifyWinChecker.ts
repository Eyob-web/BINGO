// server/tests/verifyWinChecker.ts
import { computeCardBitmask, evaluateWin, WINNING_MASKS } from '../src/engine/winChecker';
import { calculateSplitPot } from '../src/engine/economyEngine';

console.log('🧪 Starting Engine & Win-Checker Unit Tests...\n');

// 1. Mock 5x5 Card
const testCard = [
  [ 5, 20, 35, 50, 65 ],
  [ 2, 18, 38, 55, 72 ],
  [ 9, 25,  0, 48, 61 ], // center is 0 (FREE)
  [14, 29, 44, 59, 75 ],
  [11, 22, 33, 46, 69 ]
];

// Test Case 1: Empty draw (only FREE space marked)
let drawn = new Set<number>();
let mask = computeCardBitmask(testCard, drawn);
if (evaluateWin(mask) !== null) {
  throw new Error('Test 1 Failed: Card won with zero drawn balls!');
}
console.log('✅ Test 1 Passed: Empty draw correctly identified as no-win');

// Test Case 2: Row 0 win (5, 20, 35, 50, 65)
drawn = new Set([5, 20, 35, 50, 65]);
mask = computeCardBitmask(testCard, drawn);
let winName = evaluateWin(mask);
if (winName !== 'Row 1') {
  throw new Error(`Test 2 Failed: Expected 'Row 1', got ${winName}`);
}
console.log('✅ Test 2 Passed: Row 1 win detected accurately');

// Test Case 3: Column B win (5, 2, 9, 14, 11)
drawn = new Set([5, 2, 9, 14, 11]);
mask = computeCardBitmask(testCard, drawn);
winName = evaluateWin(mask);
if (winName !== 'Column B') {
  throw new Error(`Test 3 Failed: Expected 'Column B', got ${winName}`);
}
console.log('✅ Test 3 Passed: Column B win detected accurately');

// Test Case 4: Main Diagonal win (5, 18, FREE, 59, 69)
drawn = new Set([5, 18, 59, 69]); // 0 (FREE) is automatically marked!
mask = computeCardBitmask(testCard, drawn);
winName = evaluateWin(mask);
if (winName !== 'Main Diagonal') {
  throw new Error(`Test 4 Failed: Expected 'Main Diagonal', got ${winName}`);
}
console.log('✅ Test 4 Passed: Main Diagonal win with FREE space detected');

// Test Case 5: Four Corners win (5, 65, 11, 69)
drawn = new Set([5, 65, 11, 69]);
mask = computeCardBitmask(testCard, drawn);
winName = evaluateWin(mask);
if (winName !== 'Four Corners') {
  throw new Error(`Test 5 Failed: Expected 'Four Corners', got ${winName}`);
}
console.log('✅ Test 5 Passed: Four Corners win detected');

// Test Case 6: 4 out of 5 in a row (Near-miss, must NOT win)
drawn = new Set([5, 20, 35, 50]); // Missing 65
mask = computeCardBitmask(testCard, drawn);
if (evaluateWin(mask) !== null) {
  throw new Error('Test 6 Failed: Incomplete line incorrectly triggered a win');
}
console.log('✅ Test 6 Passed: Incomplete lines correctly rejected');

// Test Case 7: Split-pot economics calculation
const potResult = calculateSplitPot(50, 10, 10, 2); // 50 cards, 10 ETB stake, 10% rake, 2 simultaneous winners
// Gross: 500 ETB
// Rake (10%): 50 ETB
// Net Pool: 450 ETB
// Each winner: 225 ETB
if (potResult.totalGross !== 500 || potResult.netPrizePool !== 450 || potResult.payoutPerWinner !== 225) {
  throw new Error(`Test 7 Failed: Economy math mismatch: ${JSON.stringify(potResult)}`);
}
console.log('✅ Test 7 Passed: Economy split-pot math verified (500 gross -> 450 net -> 225 per winner)');

console.log('\n🎉 ALL PHASE 1 WIN-CHECKER & ECONOMY TESTS PASSED!');