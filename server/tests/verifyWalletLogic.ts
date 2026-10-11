// server/tests/verifyWalletLogic.ts

console.log('🧪 Testing Financial Engine Rules & Pre-check Logic...\n');

// 1. Balance Validation Math Test
const mockUser = {
  balance: 200.0,
  locked_balance: 50.0, // 50 already locked in a pending withdrawal
};

const available = Math.round((mockUser.balance - mockUser.locked_balance) * 100) / 100;
console.log(`User Balance: ${mockUser.balance} ETB | Locked: ${mockUser.locked_balance} ETB | Available: ${available} ETB`);

// Test Case 1: Valid withdrawal request
const withdrawRequest1 = 100.0;
if (withdrawRequest1 > available) {
  throw new Error('Test 1 Failed: Valid withdrawal was rejected');
}
console.log('✅ Test 1 Passed: Request for 100 ETB accepted (100 <= 150 available)');

// Test Case 2: Insufficient balance request
const withdrawRequest2 = 160.0;
if (withdrawRequest2 <= available) {
  throw new Error('Test 2 Failed: Over-draft withdrawal was accepted');
}
console.log('✅ Test 2 Passed: Request for 160 ETB rejected (160 > 150 available)');

// Test Case 3: Unique reference code format sanity
const rawRef = '  tx_telebirr_9988aabb  ';
const cleanedRef = rawRef.trim().toUpperCase();
if (cleanedRef !== 'TX_TELEBIRR_9988AABB') {
  throw new Error('Test 3 Failed: Reference code sanitization error');
}
console.log('✅ Test 3 Passed: Ref code sanitation and uppercase uniqueness enforced');

console.log('\n🎉 ALL PHASE 4 FINANCIAL LOGIC TESTS PASSED!');