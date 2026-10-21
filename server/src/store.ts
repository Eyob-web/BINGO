import dotenv from 'dotenv';
dotenv.config();
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const DB_FILE = path.join(__dirname, '..', 'data_store.json');

export interface ReferralRecord { referredBy?: string; inviteCount: number; totalBonusEarned: number; invitees: string[]; }

export interface StoredData {
  balances: Record<string, number>; 
  bonusBalances: Record<string, number>; 
  wageringTargets: Record<string, number>; 
  wageringProgress: Record<string, number>; 
  referrals: Record<string, ReferralRecord>; 
  settings: {
    lobbyDuration: number; cardPrice: number; minCardsToStart: number; systemPercentage: number; ballCalloutSpeed: number; referralBonusAmount: number; wageringMultiplier: number;  
  };
  paymentAccounts: Array<any>; transactions: Array<any>; activeRoundCards: Record<string, number[]>; houseProfit: number; telegramChatIds: number[];
}

const DEFAULT_DATA: StoredData = {
  balances: {}, bonusBalances: {}, wageringTargets: {}, wageringProgress: {}, referrals: {},
  settings: { lobbyDuration: 60, cardPrice: 10, minCardsToStart: 2, systemPercentage: 10, ballCalloutSpeed: 3000, referralBonusAmount: 20, wageringMultiplier: 3 },
  paymentAccounts: [], transactions: [], activeRoundCards: {}, houseProfit: 0, telegramChatIds: []
};

let memoryStore: StoredData = { ...DEFAULT_DATA };
let isDbReady = false; 

const StoreSchema = new mongoose.Schema({
  documentId: { type: String, default: 'main_db' },
  data: { type: Object, default: DEFAULT_DATA }
}, { minimize: false });

const StoreModel = mongoose.model('Store', StoreSchema);

export const initDatabase = async () => {
  const uri = process.env.MONGO_URI;
  if (uri) {
    try {
      await mongoose.connect(uri);
      console.log("🟢 Connected to MongoDB Atlas Cloud");
      let doc = await StoreModel.findOne({ documentId: 'main_db' });
      if (!doc) doc = await StoreModel.create({ documentId: 'main_db', data: DEFAULT_DATA });
      
      memoryStore = { 
        ...DEFAULT_DATA, 
        ...doc.data,
        settings: { ...DEFAULT_DATA.settings, ...(doc.data.settings || {}) }
      };

      if (!memoryStore.balances) memoryStore.balances = {};
      if (!memoryStore.bonusBalances) memoryStore.bonusBalances = {};
      if (!memoryStore.wageringTargets) memoryStore.wageringTargets = {};
      if (!memoryStore.wageringProgress) memoryStore.wageringProgress = {};
      if (!memoryStore.referrals) memoryStore.referrals = {};
      if (!memoryStore.activeRoundCards) memoryStore.activeRoundCards = {};
      if (typeof memoryStore.houseProfit !== 'number') memoryStore.houseProfit = 0;

      isDbReady = true; 
      writeDb(memoryStore);
    } catch (err) { console.error("🔴 MongoDB connection error:", err); }
  } else {
    console.log("🟡 No MONGO_URI found. Using local data_store.json fallback");
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        if (raw) {
          const parsed = JSON.parse(raw);
          memoryStore = { ...DEFAULT_DATA, ...parsed, settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) } };
        }
      }
    } catch (e) {}
    isDbReady = true; 
  }
};

function writeDb(newData: StoredData): void {
  if (!isDbReady) return; 
  memoryStore = newData;
  if (process.env.MONGO_URI) {
    StoreModel.updateOne({ documentId: 'main_db' }, { $set: { data: memoryStore } }).catch(e => console.error("Mongo Save Error:", e));
  } else {
    try { fs.writeFileSync(DB_FILE, JSON.stringify(memoryStore, null, 2), 'utf8'); } catch (e) {}
  }
}

function readDb(): StoredData { return memoryStore; }

export const db = {
  getBalance: (userId: string | number) => Number(readDb().balances[String(userId)]) || 0,
  setBalance: (userId: string | number, amount: number) => { const data = readDb(); data.balances[String(userId)] = Math.max(0, Number(amount)); writeDb(data); },
  getBonusBalance: (userId: string | number) => Number(readDb().bonusBalances[String(userId)]) || 0,
  setBonusBalance: (userId: string | number, amount: number) => { const data = readDb(); data.bonusBalances[String(userId)] = Math.max(0, Number(amount)); writeDb(data); },
  addBonusBalance: (userId: string | number, amount: number) => {
    const uid = String(userId); const data = readDb();
    data.bonusBalances[uid] = (Number(data.bonusBalances[uid]) || 0) + Number(amount);
    const multiplier = data.settings.wageringMultiplier || 3;
    data.wageringTargets[uid] = (Number(data.wageringTargets[uid]) || 0) + (Number(amount) * multiplier);
    writeDb(data);
  },
  addBonusWinnings: (userId: string | number, amount: number) => { const uid = String(userId); const data = readDb(); data.bonusBalances[uid] = (Number(data.bonusBalances[uid]) || 0) + Number(amount); writeDb(data); },
  getWageringInfo: (userId: string | number) => {
    const uid = String(userId); const data = readDb();
    const target = Number(data.wageringTargets[uid]) || 0; const progress = Number(data.wageringProgress[uid]) || 0;
    return { target, progress, remaining: Math.max(0, target - progress), bonus: Number(data.bonusBalances[uid]) || 0, isUnlocked: target > 0 && progress >= target };
  },
  addWageringProgress: (userId: string | number, amount: number): { unlocked: boolean; unlockedAmount: number } => {
    const uid = String(userId); const data = readDb();
    const target = Number(data.wageringTargets[uid]) || 0;
    const newProg = (Number(data.wageringProgress[uid]) || 0) + Number(amount);
    data.wageringProgress[uid] = newProg;
    let unlocked = false; let unlockedAmount = 0;

    if (target > 0 && newProg >= target) {
      unlocked = true; unlockedAmount = Number(data.bonusBalances[uid]) || 0;
      data.balances[uid] = (Number(data.balances[uid]) || 0) + unlockedAmount;
      data.bonusBalances[uid] = 0; data.wageringTargets[uid] = 0; data.wageringProgress[uid] = 0;
    }
    writeDb(data); return { unlocked, unlockedAmount };
  },
  getReferralStats: (userId: string | number) => {
    const data = readDb(); const record = data.referrals[String(userId)] || { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    return { inviteCount: record.inviteCount || 0, totalBonusEarned: record.totalBonusEarned || 0, referredBy: record.referredBy || null };
  },
  registerReferral: (newUserId: string | number, referrerId: string | number): boolean => {
    const newUid = String(newUserId); const refUid = String(referrerId); const data = readDb();
    if (newUid === refUid || data.referrals[newUid]?.referredBy) return false; 
    if (!data.referrals[newUid]) data.referrals[newUid] = { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    data.referrals[newUid].referredBy = refUid;
    if (!data.referrals[refUid]) data.referrals[refUid] = { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    if (!data.referrals[refUid].invitees.includes(newUid)) {
      const reward = Number(data.settings.referralBonusAmount) || 20;
      data.referrals[refUid].invitees.push(newUid);
      data.referrals[refUid].inviteCount = (data.referrals[refUid].inviteCount || 0) + 1;
      data.referrals[refUid].totalBonusEarned = (data.referrals[refUid].totalBonusEarned || 0) + reward;
      data.bonusBalances[refUid] = (Number(data.bonusBalances[refUid]) || 0) + reward;
      data.wageringTargets[refUid] = (Number(data.wageringTargets[refUid]) || 0) + (reward * (data.settings.wageringMultiplier || 3));
    }
    writeDb(data); return true;
  },
  getUserProfile: (userId: string | number) => {
    const uid = String(userId); const data = readDb(); const wagering = db.getWageringInfo(uid); const referral = db.getReferralStats(uid);
    return { userId: uid, mainBalance: Number(data.balances[uid]) || 0, bonusBalance: Number(data.bonusBalances[uid]) || 0, wagering: { target: wagering.target, progress: wagering.progress, remaining: wagering.remaining }, referral: { inviteCount: referral.inviteCount, totalBonusEarned: referral.totalBonusEarned, rewardPerInvite: data.settings.referralBonusAmount } };
  },
  getSettings: () => readDb().settings || DEFAULT_DATA.settings,
  saveSettings: (lobbyDuration: number, cardPrice: number, minCardsToStart: number, systemPercentage: number, ballCalloutSpeed: number, referralBonusAmount?: number, wageringMultiplier?: number) => {
    const data = readDb();
    data.settings = {
      lobbyDuration: Number(lobbyDuration), cardPrice: Number(cardPrice), minCardsToStart: Number(minCardsToStart), systemPercentage: Number(systemPercentage), ballCalloutSpeed: Number(ballCalloutSpeed),
      referralBonusAmount: referralBonusAmount !== undefined ? Number(referralBonusAmount) : (data.settings.referralBonusAmount || 20),
      wageringMultiplier: wageringMultiplier !== undefined ? Number(wageringMultiplier) : (data.settings.wageringMultiplier || 3)
    };
    writeDb(data);
  },
  getPaymentAccounts: () => readDb().paymentAccounts || [],
  savePaymentAccounts: (accounts: any[]) => { const data = readDb(); data.paymentAccounts = accounts; writeDb(data); },
  getTransactions: () => readDb().transactions || [],
  addTransaction: (tx: any) => { const data = readDb(); data.transactions.unshift(tx); writeDb(data); },
  updateTransactionStatus: (id: string, status: 'APPROVED' | 'REJECTED') => {
    const data = readDb(); const tx = data.transactions.find((t: any) => String(t.id) === String(id));
    if (tx) { tx.status = status; writeDb(data); } return tx;
  },
  getActiveCards: (userId: string | number) => readDb().activeRoundCards[String(userId)] || [],
  setActiveCards: (userId: string | number, cards: number[]) => { const data = readDb(); data.activeRoundCards[String(userId)] = cards; writeDb(data); },
  clearAllActiveCards: () => { const data = readDb(); data.activeRoundCards = {}; writeDb(data); },
  getAllActiveCardsCount: () => {
    const data = readDb(); let count = 0;
    Object.values(data.activeRoundCards).forEach((arr: any) => { count += arr.length; });
    return count;
  },
  
  // 🚨 STRICT NUMBER FIX: Guarantees House Profit is never saved as NaN or a string 🚨
  addHouseProfit: (amount: number) => { 
    const data = readDb(); 
    const safeCurrent = Number(data.houseProfit) || 0;
    const safeAmount = Number(amount) || 0;
    data.houseProfit = safeCurrent + safeAmount; 
    writeDb(data); 
  },

  saveChatId: (chatId: number) => {
    const data = readDb(); if (!data.telegramChatIds) data.telegramChatIds = [];
    if (!data.telegramChatIds.includes(chatId)) { data.telegramChatIds.push(chatId); writeDb(data); }
  },
  getAllChatIds: () => readDb().telegramChatIds || [],
  getStats: () => {
    const data = readDb(); const totalUsers = Object.keys(data.balances).length;
    let depToday = 0, withToday = 0, depAll = 0, withAll = 0; const today = new Date().toISOString().split('T')[0];
    (data.transactions || []).forEach(tx => {
      if (tx.status === 'APPROVED') {
        const isToday = tx.createdAt?.startsWith(today);
        if (tx.type === 'DEPOSIT') { depAll += Number(tx.amount); if (isToday) depToday += Number(tx.amount); } 
        else if (tx.type === 'WITHDRAW') { withAll += Number(tx.amount); if (isToday) withToday += Number(tx.amount); }
      }
    });
    return { totalUsers, depToday, withToday, depAll, withAll, houseProfit: Number(data.houseProfit) || 0 };
  }
};