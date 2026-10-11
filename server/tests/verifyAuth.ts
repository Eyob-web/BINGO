// server/tests/verifyAuth.ts
import * as crypto from 'crypto';
import { verifyTelegramInitData } from '../src/auth/telegramAuth';

console.log('🧪 Testing Telegram initData Cryptographic Auth...\n');

const MOCK_BOT_TOKEN = '123456789:ABCdefGHIjklMNOpqrSTUvwxYZ';
const mockUser = {
  id: 99887766,
  first_name: 'Daniel',
  username: 'danielm',
};

// 1. Forge a legitimate initData string as Telegram would create it
const authDate = Math.floor(Date.now() / 1000).toString();
const userStr = JSON.stringify(mockUser);

const rawPairs = [
  `auth_date=${authDate}`,
  `user=${userStr}`,
];
rawPairs.sort();
const checkString = rawPairs.join('\n');

const secretKey = crypto.createHmac('sha256', 'WebAppData').update(MOCK_BOT_TOKEN).digest();
const validHash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');

const validInitData = `auth_date=${authDate}&user=${encodeURIComponent(userStr)}&hash=${validHash}`;

// Test Case 1: Valid initData passes
const verifiedUser = verifyTelegramInitData(validInitData, MOCK_BOT_TOKEN);
if (!verifiedUser || verifiedUser.id !== 99887766 || verifiedUser.first_name !== 'Daniel') {
  throw new Error('Test 1 Failed: Valid initData was rejected!');
}
console.log('✅ Test 1 Passed: Valid Telegram signature successfully verified');

// Test Case 2: Tampered/forged data fails
const tamperedInitData = validInitData.replace('Daniel', 'Hacker');
const tamperedUser = verifyTelegramInitData(tamperedInitData, MOCK_BOT_TOKEN);
if (tamperedUser !== null) {
  throw new Error('Test 2 Failed: Tampered data was accepted!');
}
console.log('✅ Test 2 Passed: Tampered/forged signature strictly rejected');

console.log('\n🎉 ALL PHASE 2 AUTH TESTS PASSED!');