import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const DB_FILE = path.join(__dirname, '..', 'data_store.json');

export interface ReferralRecord {
  referredBy?: string;
  inviteCount: number;
  totalBonusEarned: number;
  invitees: string[];
}

export interface StoredData {
  balances: Record<string, number>; 
  bonusBalances: Record<string, number>; 
  wageringTargets: Record<string, number>; 
  wageringProgress: Record<string, number>; 
  referrals: Record<string, ReferralRecord>; 
  settings: {
    lobbyDuration: number;
    cardPrice: number;
    minCardsToStart: number;
    systemPercentage: number;
    ballCalloutSpeed: number;
    referralBonusAmount: number; 
    wageringMultiplier: number;  
  };
  paymentAccounts: Array<any>;
  transactions: Array<any>;
  activeRoundCards: Record<string, number[]>;
  houseProfit: number;
  telegramChatIds: number[];
}

const DEFAULT_DATA: StoredData = {
  balances: {},
  bonusBalances: {},
  wageringTargets: {},
  wageringProgress: {},
  referrals: {},
  settings: {
    lobbyDuration: 60,
    cardPrice: 10,
    minCardsToStart: 2,
    systemPercentage: 10,
    ballCalloutSpeed: 3000,
    referralBonusAmount: 20,
    wageringMultiplier: 3
  },
  paymentAccounts: [],
  transactions: [],
  activeRoundCards: {},
  houseProfit: 0,
  telegramChatIds: []
};

let memoryStore: StoredData = { ...DEFAULT_DATA };

// 🚨 THE SAFETY LOCK: Prevents overwriting the DB on startup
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
      
      memoryStore = { ...DEFAULT_DATA, ...doc.data };

      if (!memoryStore.bonusBalances) memoryStore.bonusBalances = {};
      if (!memoryStore.wageringTargets) memoryStore.wageringTargets = {};
      if (!memoryStore.wageringProgress) memoryStore.wageringProgress = {};
      if (!memoryStore.referrals) memoryStore.referrals = {};
      if (!memoryStore.telegramChatIds) memoryStore.telegramChatIds = [];
      if (!memoryStore.settings.referralBonusAmount) memoryStore.settings.referralBonusAmount = 20;
      if (!memoryStore.settings.wageringMultiplier) memoryStore.settings.wageringMultiplier = 3;

      // 🔓 UNLOCK WRITES: Data is safely loaded from the cloud
      isDbReady = true; 
      writeDb(memoryStore);
    } catch (err) {
      console.error("🔴 MongoDB connection error:", err);
    }
  } else {
    console.log("🟡 No MONGO_URI found. Using local data_store.json fallback");
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        if (raw) memoryStore = { ...DEFAULT_DATA, ...JSON.parse(raw) };
      }
    } catch (e) {}
    
    // 🔓 UNLOCK WRITES: Local fallback is loaded
    isDbReady = true; 
  }
};

function writeDb(newData: StoredData): void {
  memoryStore = newData;
  
  // 🛑 THE LIFESAVER: Block all saves until the database has finished booting
  if (!isDbReady) return; 

  if (process.env.MONGO_URI) {
    StoreModel.updateOne({ documentId: 'main_db' }, { data: memoryStore }).catch(e => console.error("Mongo Save Error:", e));
  } else {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(memoryStore, null, 2), 'utf8');
    } catch (e) {}
  }
}

function readDb(): StoredData {
  return memoryStore;
}

export const db = {
  // --- MAIN WALLET (Withdrawable) ---
  getBalance: (userId: string | number) => Number(readDb().balances[String(userId)]) || 0,
  setBalance: (userId: string | number, amount: number) => {
    const data = readDb();
    data.balances[String(userId)] = Math.max(0, Number(amount));
    writeDb(data);
  },

  // --- BONUS WALLET (Locked) ---
  getBonusBalance: (userId: string | number) => Number(readDb().bonusBalances[String(userId)]) || 0,
  setBonusBalance: (userId: string | number, amount: number) => {
    const data = readDb();
    data.bonusBalances[String(userId)] = Math.max(0, Number(amount));
    writeDb(data);
  },
  addBonusBalance: (userId: string | number, amount: number) => {
    const uid = String(userId);
    const data = readDb();
    const current = Number(data.bonusBalances[uid]) || 0;
    data.bonusBalances[uid] = current + Number(amount);

    const multiplier = data.settings.wageringMultiplier || 3;
    const additionalTarget = Number(amount) * multiplier;
    data.wageringTargets[uid] = (Number(data.wageringTargets[uid]) || 0) + additionalTarget;

    writeDb(data);
  },
  addBonusWinnings: (userId: string | number, amount: number) => {
    const uid = String(userId);
    const data = readDb();
    data.bonusBalances[uid] = (Number(data.bonusBalances[uid]) || 0) + Number(amount);
    writeDb(data);
  },

  // --- WAGERING ENGINE ---
  getWageringInfo: (userId: string | number) => {
    const uid = String(userId);
    const data = readDb();
    const target = Number(data.wageringTargets[uid]) || 0;
    const progress = Number(data.wageringProgress[uid]) || 0;
    const remaining = Math.max(0, target - progress);
    const bonus = Number(data.bonusBalances[uid]) || 0;
    return { target, progress, remaining, bonus, isUnlocked: target > 0 && progress >= target };
  },
  addWageringProgress: (userId: string | number, amount: number): { unlocked: boolean; unlockedAmount: number } => {
    const uid = String(userId);
    const data = readDb();
    const target = Number(data.wageringTargets[uid]) || 0;
    const currentProg = Number(data.wageringProgress[uid]) || 0;
    const newProg = currentProg + Number(amount);
    data.wageringProgress[uid] = newProg;

    let unlocked = false;
    let unlockedAmount = 0;

    if (target > 0 && newProg >= target) {
      unlocked = true;
      unlockedAmount = Number(data.bonusBalances[uid]) || 0;

      data.balances[uid] = (Number(data.balances[uid]) || 0) + unlockedAmount;
      data.bonusBalances[uid] = 0;
      data.wageringTargets[uid] = 0;
      data.wageringProgress[uid] = 0;
    }

    writeDb(data);
    return { unlocked, unlockedAmount };
  },

  // --- REFERRAL ENGINE ---
  getReferralStats: (userId: string | number) => {
    const uid = String(userId);
    const data = readDb();
    const record = data.referrals[uid] || { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    return {
      inviteCount: record.inviteCount || 0,
      totalBonusEarned: record.totalBonusEarned || 0,
      referredBy: record.referredBy || null
    };
  },
  registerReferral: (newUserId: string | number, referrerId: string | number): boolean => {
    const newUid = String(newUserId);
    const refUid = String(referrerId);
    const data = readDb();

    if (newUid === refUid) return false; 
    if (data.referrals[newUid]?.referredBy) return false; 

    if (!data.referrals[newUid]) {
      data.referrals[newUid] = { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    }
    data.referrals[newUid].referredBy = refUid;

    if (!data.referrals[refUid]) {
      data.referrals[refUid] = { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    }

    if (!data.referrals[refUid].invitees.includes(newUid)) {
      const reward = Number(data.settings.referralBonusAmount) || 20;
      data.referrals[refUid].invitees.push(newUid);
      data.referrals[refUid].inviteCount = (data.referrals[refUid].inviteCount || 0) + 1;
      data.referrals[refUid].totalBonusEarned = (data.referrals[refUid].totalBonusEarned || 0) + reward;

      const currentBonus = Number(data.bonusBalances[refUid]) || 0;
      data.bonusBalances[refUid] = currentBonus + reward;

      const multiplier = data.settings.wageringMultiplier || 3;
      data.wageringTargets[refUid] = (Number(data.wageringTargets[refUid]) || 0) + (reward * multiplier);
    }

    writeDb(data);
    return true;
  },

  // --- FULL USER PROFILE BUNDLE ---
  getUserProfile: (userId: string | number) => {
    const uid = String(userId);
    const data = readDb();
    const mainBalance = Number(data.balances[uid]) || 0;
    const bonusBalance = Number(data.bonusBalances[uid]) || 0;
    const wagering = db.getWageringInfo(uid);
    const referral = db.getReferralStats(uid);

    return {
      userId: uid,
      mainBalance,
      bonusBalance,
      wagering: {
        target: wagering.target,
        progress: wagering.progress,
        remaining: wagering.remaining
      },
      referral: {
        inviteCount: referral.inviteCount,
        totalBonusEarned: referral.totalBonusEarned,
        rewardPerInvite: data.settings.referralBonusAmount
      }
    };
  },

  // --- SETTINGS & CONFIG ---
  getSettings: () => readDb().settings || DEFAULT_DATA.settings,
  saveSettings: (
    lobbyDuration: number, cardPrice: number, minCardsToStart: number, systemPercentage: number, ballCalloutSpeed: number, referralBonusAmount?: number, wageringMultiplier?: number
  ) => {
    const data = readDb();
    data.settings = {
      lobbyDuration: Number(lobbyDuration), cardPrice: Number(cardPrice), minCardsToStart: Number(minCardsToStart), systemPercentage: Number(systemPercentage), ballCalloutSpeed: Number(ballCalloutSpeed),
      referralBonusAmount: referralBonusAmount !== undefined ? Number(referralBonusAmount) : (data.settings.referralBonusAmount || 20),
      wageringMultiplier: wageringMultiplier !== undefined ? Number(wageringMultiplier) : (data.settings.wageringMultiplier || 3)
    };
    writeDb(data);
  },

  // --- PAYMENTS & TRANSACTIONS ---
  getPaymentAccounts: () => readDb().paymentAccounts || [],
  savePaymentAccounts: (accounts: any[]) => { const data = readDb(); data.paymentAccounts = accounts; writeDb(data); },
  getTransactions: () => readDb().transactions || [],
  addTransaction: (tx: any) => { const data = readDb(); data.transactions.unshift(tx); writeDb(data); },
  updateTransactionStatus: (id: string, status: 'APPROVED' | 'REJECTED') => {
    const data = readDb();
    const tx = data.transactions.find((t: any) => String(t.id) === String(id));
    if (tx) { tx.status = status; writeDb(data); }
    return tx;
  },

  // --- ACTIVE ROUND CARDS & PROFITS ---
  getActiveCards: (userId: string | number) => readDb().activeRoundCards[String(userId)] || [],
  setActiveCards: (userId: string | number, cards: number[]) => { const data = readDb(); data.activeRoundCards[String(userId)] = cards; writeDb(data); },
  clearAllActiveCards: () => { const data = readDb(); data.activeRoundCards = {}; writeDb(data); },
  getAllActiveCardsCount: () => {
    const data = readDb();
    let count = 0;
    Object.values(data.activeRoundCards).forEach((arr: any) => { count += arr.length; });
    return count;
  },
  addHouseProfit: (amount: number) => { const data = readDb(); data.houseProfit += amount; writeDb(data); },

  // --- TELEGRAM CHAT IDENTIFIERS ---
  saveChatId: (chatId: number) => {
    const data = readDb();
    if (!data.telegramChatIds) data.telegramChatIds = [];
    if (!data.telegramChatIds.includes(chatId)) { data.telegramChatIds.push(chatId); writeDb(data); }
  },
  getAllChatIds: () => readDb().telegramChatIds || [],

  // --- STATS OVERVIEW ---
  getStats: () => {
    const data = readDb();
    const totalUsers = Object.keys(data.balances).length;
    let depToday = 0, withToday = 0, depAll = 0, withAll = 0;
    const today = new Date().toISOString().split('T')[0];
    (data.transactions || []).forEach(tx => {
      if (tx.status === 'APPROVED') {
        const isToday = tx.createdAt?.startsWith(today);
        if (tx.type === 'DEPOSIT') {
          depAll += Number(tx.amount);
          if (isToday) depToday += Number(tx.amount);
        } else if (tx.type === 'WITHDRAW') {
          withAll += Number(tx.amount);
          if (isToday) withToday += Number(tx.amount);
        }
      }
    });
    return { totalUsers, depToday, withToday, depAll, withAll, houseProfit: data.houseProfit };
  }
};