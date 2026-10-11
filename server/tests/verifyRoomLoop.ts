// server/tests/verifyRoomLoop.ts
import { BingoRoom } from '../src/engine/roomManager';

console.log('🧪 Starting Multiplayer Room State Machine Simulation...\n');

const room = new BingoRoom('test-room', 10);

// Test 1: Selecting a card
const sel1 = room.selectCard(1001, 42); // User 1001 selects Card #42
if (!sel1.success) throw new Error('Test 1 Failed: Could not select card 42');
console.log('✅ Test 1 Passed: User 1001 successfully selected Card #42');

// Test 2: Double-booking protection (User 1002 tries to select same Card #42)
const sel2 = room.selectCard(1002, 42);
if (sel2.success) throw new Error('Test 2 Failed: Card 42 was double-booked!');
console.log('✅ Test 2 Passed: Double-booking blocked (Card #42 rejected for User 1002)');

// Test 3: User 1002 selects Card #88
const sel3 = room.selectCard(1002, 88);
if (!sel3.success) throw new Error('Test 3 Failed: Could not select card 88');
console.log('✅ Test 3 Passed: User 1002 selected Card #88');

// Test 4: Deselection
const desel = room.deselectCard(1001, 42);
if (!desel.success) throw new Error('Test 4 Failed: Deselection failed');
console.log('✅ Test 4 Passed: Card #42 successfully released');

// Re-select Card #42 for user 1001
room.selectCard(1001, 42);

// Test 5: Verify Active Cards
if (room.selectedCards.size !== 2) {
  throw new Error(`Test 5 Failed: Expected 2 active cards, got ${room.selectedCards.size}`);
}
console.log('✅ Test 5 Passed: Room properly tracking 2 active cards (#42 and #88)');

console.log('\n🎉 ALL PHASE 3 ROOM ENGINE LOGIC TESTS PASSED!');
process.exit(0);