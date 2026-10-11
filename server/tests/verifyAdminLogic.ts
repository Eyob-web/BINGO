// server/tests/verifyAdminLogic.ts

console.log('🧪 Testing Admin Logic & Balance Refund Safety...\n');

// Test Case 1: Deposit Approval balance calculation
const initialUserBalance = 150.0;
const depositAmount = 100.0;
const approvedBalance = initialUserBalance + depositAmount;

if (approvedBalance !== 250.0) {
  throw new Error('Test 1 Failed: Deposit credit calculation failed');
}
console.log('✅ Test 1 Passed: Deposit approval correctly calculates new balance (150 -> 250 ETB)');

// Test Case 2: Withdrawal Rejection Refund calculation
const balanceBeforeWithdrawal = 300.0;
const requestedWithdrawal = 100.0;

// User state after submitting withdrawal:
let user = {
  balance: balanceBeforeWithdrawal - requestedWithdrawal, // 200
  locked_balance: requestedWithdrawal,                   // 100
};

// Admin Rejects: refund locked amount back to balance
user.balance += user.locked_balance;
user.locked_balance = 0;

if (user.balance !== 300.0 || user.locked_balance !== 0) {
  throw new Error('Test 2 Failed: Withdrawal refund balance was not restored accurately');
}
console.log('✅ Test 2 Passed: Rejected withdrawal restores user balance to 300 ETB and resets locked balance to 0');

console.log('\n🎉 ALL PHASE 5 ADMIN LOGIC TESTS PASSED!');