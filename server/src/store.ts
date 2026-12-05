import dotenv from 'dotenv';
dotenv.config();
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const DB_FILE = path.join(__dirname, '..', 'data_store.json');
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // East Africa Time (UTC+3)
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// Returns the exact timestamp for Monday 00:00:00 EAT of the current week
function getCurrentMondayStartMs(): number {
  const nowEat = new Date(Date.now() + EAT_OFFSET_MS);
  const day = nowEat.getUTCDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const diffToMonday = day === 0 ? 6 : day - 1;
  nowEat.setUTCDate(nowEat.getUTCDate() - diffToMonday);
  nowEat.setUTCHours(0, 0, 0, 0);
  return nowEat.getTime() - EAT_OFFSET_MS;
}

export interface BonusQueueItem {
  id: string;
  amount: number;
  wageringTarget: number;
  wageringProgress: number;
}

export interface ReferralRecord {
  referredBy?: string;
  inviteCount: number;
  totalBonusEarned: number;
  invitees: string[];
}

export interface LeaderboardEntry {
  userId: string;
  username: string;
  totalWinnings: number;
  winsCount: number;
}

export interface StoredData {
  usernames: Record<string, string>;
  balances: Record<string, number>;
  bonusBalances: Record<string, number>;
  bonusQueues: Record<string, BonusQueueItem[]>;
  wageringTargets: Record<string, number>;
  wageringProgress: Record<string, number>;
  referrals: Record<string, ReferralRecord>;
  phoneNumbers: Record<string, string>;
  welcomeBonusClaimed: Record<string, boolean>;
  firstDepositClaimed: Record<string, boolean>;
  leaderboard: Record<string, LeaderboardEntry>;
  leaderboardResetAt: number;
  settings: {
    lobbyDuration: number;
    cardPrice: number;
    minCardsToStart: number;
    systemPercentage: number;
    ballCalloutSpeed: number;
    referralBonusAmount: number;
    wageringMultiplier: number;
    minDeposit: number;
    minWithdrawal: number;
    welcomeBonusAmount: number;
    firstDepositBonusPercent: number;
    happyHourEnabled: boolean;
    happyHourBonusPercent: number;
    botCount: number;
    botWinInterval: number;
  };
  paymentAccounts: Array<any>;
  transactions: Array<any>;
  activeRoundCards: Record<string, number[]>;
  houseProfit: number;
  telegramChatIds: number[];
}

const DEFAULT_DATA: StoredData = {
  usernames: {},
  balances: {},
  bonusBalances: {},
  bonusQueues: {},
  wageringTargets: {},
  wageringProgress: {},
  referrals: {},
  phoneNumbers: {},
  welcomeBonusClaimed: {},
  firstDepositClaimed: {},
  leaderboard: {},
  leaderboardResetAt: getCurrentMondayStartMs(),
  settings: {
    lobbyDuration: 60,
    cardPrice: 10,
    minCardsToStart: 2,
    systemPercentage: 10,
    ballCalloutSpeed: 3000,
    referralBonusAmount: 20,
    wageringMultiplier: 3,
    minDeposit: 50,
    minWithdrawal: 100,
    welcomeBonusAmount: 0,
    firstDepositBonusPercent: 0,
    happyHourEnabled: false,
    happyHourBonusPercent: 0,
    botCount: 0,
    botWinInterval: 10
  },
  paymentAccounts: [],
  transactions: [],
  activeRoundCards: {},
  houseProfit: 0,
  telegramChatIds: []
};

let memoryStore: StoredData = { ...DEFAULT_DATA };
let isDbReady = false;

const StoreSchema = new mongoose.Schema(
  {
    documentId: { type: String, default: 'main_db' },
    data: { type: Object, default: DEFAULT_DATA }
  },
  { minimize: false }
);

const StoreModel = mongoose.model('Store', StoreSchema);

function backfillRegisteredUsers(data: StoredData): void {
  if (!data.usernames) data.usernames = {};
  if (!data.balances) data.balances = {};

  (data.transactions || []).forEach((tx: any) => {
    const uid = String(tx?.userId || '');
    if (uid && !uid.startsWith('Demo_')) {
      if (tx.username && !data.usernames[uid]) {
        data.usernames[uid] = String(tx.username);
      }
      if (data.balances[uid] === undefined) {
        data.balances[uid] = 0;
      }
    }
  });

  const existingIds = new Set<string>([
    ...Object.keys(data.usernames || {}),
    ...Object.keys(data.phoneNumbers || {}),
    ...Object.keys(data.bonusQueues || {}),
    ...Object.keys(data.referrals || {}),
    ...Object.keys(data.welcomeBonusClaimed || {})
  ]);

  existingIds.forEach(uid => {
    if (uid && !uid.startsWith('Demo_') && data.balances[uid] === undefined) {
      data.balances[uid] = 0;
    }
  });
}

export const initDatabase = async () => {
  const uri = process.env.MONGO_URI;
  if (uri) {
    try {
      await mongoose.connect(uri);
      if (uri.includes('musika_bingo_local')) {
        console.log('🟠 Connected to ATLAS CLOUD (Isolated LOCAL TESTING Database)');
      } else {
        console.log('🟢 Connected to MongoDB Atlas Cloud');
      }

      let doc = await StoreModel.findOne({ documentId: 'main_db' });
      if (!doc) doc = await StoreModel.create({ documentId: 'main_db', data: DEFAULT_DATA });

      memoryStore = {
        ...DEFAULT_DATA,
        ...doc.data,
        settings: { ...DEFAULT_DATA.settings, ...(doc.data.settings || {}) }
      };

      if (!memoryStore.usernames) memoryStore.usernames = {};
      if (!memoryStore.balances) memoryStore.balances = {};
      if (!memoryStore.bonusBalances) memoryStore.bonusBalances = {};
      if (!memoryStore.bonusQueues) memoryStore.bonusQueues = {};
      if (!memoryStore.wageringTargets) memoryStore.wageringTargets = {};
      if (!memoryStore.wageringProgress) memoryStore.wageringProgress = {};
      if (!memoryStore.referrals) memoryStore.referrals = {};
      if (!memoryStore.phoneNumbers) memoryStore.phoneNumbers = {};
      if (!memoryStore.welcomeBonusClaimed) memoryStore.welcomeBonusClaimed = {};
      if (!memoryStore.firstDepositClaimed) memoryStore.firstDepositClaimed = {};
      if (!memoryStore.leaderboard) memoryStore.leaderboard = {};
      if (!memoryStore.leaderboardResetAt) memoryStore.leaderboardResetAt = getCurrentMondayStartMs();
      if (!memoryStore.activeRoundCards) memoryStore.activeRoundCards = {};
      if (typeof memoryStore.houseProfit !== 'number') memoryStore.houseProfit = 0;

      isDbReady = true;
      backfillRegisteredUsers(memoryStore);
      ensureWeeklyLeaderboardReset(memoryStore);
      writeDb(memoryStore);
    } catch (err) {
      console.error('❌ MongoDB connection error:', err);
    }
  } else {
    console.log('🟠 No MONGO_URI found. Using local data_store.json fallback');
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        if (raw) {
          const parsed = JSON.parse(raw);
          memoryStore = {
            ...DEFAULT_DATA,
            ...parsed,
            settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) }
          };
        }
      }
    } catch (e) {}
    isDbReady = true;
    backfillRegisteredUsers(memoryStore);
    ensureWeeklyLeaderboardReset(memoryStore);
  }
};

function writeDb(newData: StoredData): void {
  if (!isDbReady) return;
  memoryStore = newData;
  if (process.env.MONGO_URI) {
    StoreModel.updateOne({ documentId: 'main_db' }, { $set: { data: memoryStore } }).catch(e =>
      console.error('Mongo Save Error:', e)
    );
  } else {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(memoryStore, null, 2), 'utf8');
    } catch (e) {}
  }
}

function readDb(): StoredData {
  return memoryStore;
}

// Automatically resets the leaderboard every Monday at 00:00 EAT (Mon–Sun cycle)
function ensureWeeklyLeaderboardReset(data: StoredData): void {
  const currentMonday = getCurrentMondayStartMs();
  if (!data.leaderboardResetAt || data.leaderboardResetAt < currentMonday) {
    data.leaderboard = {};
    data.leaderboardResetAt = currentMonday;
    writeDb(data);
    console.log('🔄 Weekly Leaderboard automatically reset (New Mon–Sun week started).');
  }
}

export const db = {
  getAllBalances: () => readDb().balances || {},
  getBalance: (userId: string | number) => Number(readDb().balances[String(userId)]) || 0,
  setBalance: (userId: string | number, amount: number) => {
    const data = readDb();
    data.balances[String(userId)] = Math.max(0, Number(amount));
    writeDb(data);
  },

  // Returns TOTAL bonus balance (active bonus + all queued bonuses)
  getBonusBalance: (userId: string | number) => {
    const uid = String(userId);
    const data = readDb();
    const queue = data.bonusQueues?.[uid] || [];
    if (queue.length > 0) {
      return Number(queue.reduce((sum, item) => sum + Number(item.amount || 0), 0).toFixed(2));
    }
    return Number(data.bonusBalances[uid]) || 0;
  },

  // Updates bonus balance (deducts from active bonus first; if active hits 0, clears its wagering and starts next queued bonus)
  setBonusBalance: (userId: string | number, amount: number) => {
    const uid = String(userId);
    const data = readDb();
    if (!data.bonusQueues) data.bonusQueues = {};
    const targetTotal = Math.max(0, Number(amount));
    const currentTotal = db.getBonusBalance(uid);
    const diff = Number((targetTotal - currentTotal).toFixed(2));

    if (!data.bonusQueues[uid] || data.bonusQueues[uid].length === 0) {
      if (targetTotal > 0) {
        const multiplier = data.settings.wageringMultiplier || 3;
        data.bonusQueues[uid] = [
          {
            id: Date.now().toString(),
            amount: targetTotal,
            wageringTarget: Number((targetTotal * multiplier).toFixed(2)),
            wageringProgress: 0
          }
        ];
      } else {
        data.bonusQueues[uid] = [];
      }
    } else if (diff < 0) {
      let toDeduct = Math.abs(diff);
      while (toDeduct > 0 && data.bonusQueues[uid].length > 0) {
        const active = data.bonusQueues[uid][0];
        if (active.amount <= toDeduct) {
          toDeduct = Number((toDeduct - active.amount).toFixed(2));
          data.bonusQueues[uid].shift();
        } else {
          active.amount = Number((active.amount - toDeduct).toFixed(2));
          toDeduct = 0;
        }
      }
    } else if (diff > 0) {
      data.bonusQueues[uid][0].amount = Number((data.bonusQueues[uid][0].amount + diff).toFixed(2));
    }

    data.bonusBalances[uid] = Number(
      (data.bonusQueues[uid] || []).reduce((sum, item) => sum + Number(item.amount || 0), 0).toFixed(2)
    );
    writeDb(data);
  },

  // Pushes a brand-new bonus into the queue (waits its turn for wagering)
  addBonusBalance: (userId: string | number, amount: number) => {
    const uid = String(userId);
    const data = readDb();
    const safeAmount = Math.max(0, Number(amount) || 0);
    if (safeAmount <= 0) return;

    if (!data.bonusQueues) data.bonusQueues = {};
    if (!data.bonusQueues[uid]) data.bonusQueues[uid] = [];

    const multiplier = data.settings.wageringMultiplier || 3;
    data.bonusQueues[uid].push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      amount: safeAmount,
      wageringTarget: Number((safeAmount * multiplier).toFixed(2)),
      wageringProgress: 0
    });

    data.bonusBalances[uid] = Number(
      data.bonusQueues[uid].reduce((sum, item) => sum + Number(item.amount || 0), 0).toFixed(2)
    );
    writeDb(data);
  },

  // Credits a bonus to all registered users at once
  creditAllUsersBonus: (amount: number): string[] => {
    const safeAmount = Math.max(0, Number(amount) || 0);
    if (safeAmount <= 0) return [];
    const users = db.getAllUsers();
    const updatedIds: string[] = [];
    for (const u of users) {
      db.addBonusBalance(u.id, safeAmount);
      updatedIds.push(String(u.id));
    }
    return updatedIds;
  },

  // Adds bonus round winnings to the currently active bonus
  addBonusWinnings: (userId: string | number, amount: number) => {
    const uid = String(userId);
    const data = readDb();
    const safeAmount = Math.max(0, Number(amount) || 0);
    if (safeAmount <= 0) return;

    if (!data.bonusQueues) data.bonusQueues = {};
    if (!data.bonusQueues[uid] || data.bonusQueues[uid].length === 0) {
      data.balances[uid] = Number(((Number(data.balances[uid]) || 0) + safeAmount).toFixed(2));
    } else {
      data.bonusQueues[uid][0].amount = Number((data.bonusQueues[uid][0].amount + safeAmount).toFixed(2));
      data.bonusBalances[uid] = Number(
        data.bonusQueues[uid].reduce((sum, item) => sum + Number(item.amount || 0), 0).toFixed(2)
      );
    }
    writeDb(data);
  },

  // Phone Number Verification
  getPhoneNumber: (userId: string | number) => readDb().phoneNumbers?.[String(userId)] || '',
  hasPhoneNumber: (userId: string | number) => Boolean(readDb().phoneNumbers?.[String(userId)]),
  setPhoneNumber: (userId: string | number, phone: string) => {
    const uid = String(userId);
    const data = readDb();
    if (!data.phoneNumbers) data.phoneNumbers = {};
    if (!data.balances) data.balances = {};
    data.phoneNumbers[uid] = String(phone).trim();
    if (data.balances[uid] === undefined) {
      data.balances[uid] = 0;
    }
    writeDb(data);
  },

  // New User Welcome Bonus (one-time per account once welcomeBonusAmount > 0, enters bonus queue)
  claimWelcomeBonus: (userId: string | number): { claimed: boolean; amount: number } => {
    const uid = String(userId || '').trim();
    if (!uid || uid.startsWith('Demo_')) return { claimed: false, amount: 0 };

    const data = readDb();
    if (!data.welcomeBonusClaimed) data.welcomeBonusClaimed = {};

    if (Boolean(data.welcomeBonusClaimed[uid])) {
      return { claimed: false, amount: 0 };
    }

    const welcomeAmount = Number(data.settings.welcomeBonusAmount) || 0;
    if (welcomeAmount <= 0) {
      return { claimed: false, amount: 0 };
    }

    data.welcomeBonusClaimed[uid] = true;
    if (data.balances[uid] === undefined) {
      data.balances[uid] = 0;
    }
    writeDb(data);

    db.addBonusBalance(uid, welcomeAmount);
    return { claimed: true, amount: welcomeAmount };
  },

  // First Deposit Bonus Tracking
  hasClaimedFirstDeposit: (userId: string | number): boolean => {
    const data = readDb();
    return Boolean(data.firstDepositClaimed?.[String(userId)]);
  },
  markFirstDepositClaimed: (userId: string | number) => {
    const data = readDb();
    if (!data.firstDepositClaimed) data.firstDepositClaimed = {};
    data.firstDepositClaimed[String(userId)] = true;
    writeDb(data);
  },

  // Weekly Winner Leaderboard (Mon–Sun EAT)
  recordWin: (userId: string | number, username: string, amount: number) => {
    const uid = String(userId);
    const data = readDb();
    ensureWeeklyLeaderboardReset(data);
    if (!data.leaderboard) data.leaderboard = {};
    const existing = data.leaderboard[uid] || {
      userId: uid,
      username: username || `Player_${uid.slice(-4)}`,
      totalWinnings: 0,
      winsCount: 0
    };
    existing.username = username || existing.username;
    existing.totalWinnings = Number((existing.totalWinnings + Number(amount || 0)).toFixed(2));
    existing.winsCount += 1;
    data.leaderboard[uid] = existing;
    writeDb(data);
  },
  getLeaderboard: (limit: number = 20): LeaderboardEntry[] => {
    const data = readDb();
    ensureWeeklyLeaderboardReset(data);
    return Object.values(data.leaderboard || {})
      .sort((a, b) => b.totalWinnings - a.totalWinnings)
      .slice(0, limit);
  },
  getLeaderboardResetInfo: () => {
    const currentMonday = getCurrentMondayStartMs();
    return {
      weekStartAt: currentMonday,
      nextResetAt: currentMonday + SEVEN_DAYS_MS
    };
  },
  resetLeaderboard: () => {
    const data = readDb();
    data.leaderboard = {};
    data.leaderboardResetAt = getCurrentMondayStartMs();
    writeDb(data);
  },

  // Returns wagering progress for the ACTIVE bonus only + total bonus & queued count
  getWageringInfo: (userId: string | number) => {
    const uid = String(userId);
    const data = readDb();
    const queue = data.bonusQueues?.[uid] || [];
    const active = queue[0];
    const totalBonus = db.getBonusBalance(uid);

    if (!active) {
      return {
        target: 0,
        progress: 0,
        remaining: 0,
        bonus: totalBonus,
        queuedCount: 0,
        isUnlocked: true
      };
    }

    return {
      target: Number(active.wageringTarget) || 0,
      progress: Number(active.wageringProgress) || 0,
      remaining: Math.max(0, Number((active.wageringTarget - active.wageringProgress).toFixed(2))),
      bonus: totalBonus,
      queuedCount: Math.max(0, queue.length - 1),
      isUnlocked: active.wageringTarget > 0 && active.wageringProgress >= active.wageringTarget
    };
  },

  // Advances wagering on the ACTIVE bonus; unlocks it to Cash when met and promotes the next queued bonus
  addWageringProgress: (userId: string | number, amount: number): { unlocked: boolean; unlockedAmount: number } => {
    const uid = String(userId);
    const data = readDb();
    const queue = data.bonusQueues?.[uid] || [];
    if (queue.length === 0) return { unlocked: false, unlockedAmount: 0 };

    const active = queue[0];
    active.wageringProgress = Number(((Number(active.wageringProgress) || 0) + Number(amount)).toFixed(2));

    let unlocked = false;
    let unlockedAmount = 0;

    if (active.wageringTarget > 0 && active.wageringProgress >= active.wageringTarget) {
      unlocked = true;
      unlockedAmount = Number(active.amount) || 0;
      data.balances[uid] = Number(((Number(data.balances[uid]) || 0) + unlockedAmount).toFixed(2));
      queue.shift();
    }

    data.bonusBalances[uid] = Number(
      queue.reduce((sum, item) => sum + Number(item.amount || 0), 0).toFixed(2)
    );
    writeDb(data);
    return { unlocked, unlockedAmount };
  },

  getReferralStats: (userId: string | number) => {
    const data = readDb();
    const record = data.referrals[String(userId)] || { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    return {
      inviteCount: record.inviteCount || 0,
      totalBonusEarned: record.totalBonusEarned || 0,
      referredBy: record.referredBy || null
    };
  },

  registerUser: (userId: string | number, username?: string, phoneNumber?: string) => {
    const uid = String(userId || '').trim();
    if (!uid || uid.startsWith('Demo_')) return;

    const data = readDb();
    if (!data.usernames) data.usernames = {};
    if (!data.phoneNumbers) data.phoneNumbers = {};
    if (!data.balances) data.balances = {};

    const cleanName = String(username || '').trim();
    if (cleanName && (cleanName !== 'Player' || !data.usernames[uid])) {
      data.usernames[uid] = cleanName;
    }
    if (phoneNumber) {
      data.phoneNumbers[uid] = String(phoneNumber).trim();
    }
    if (data.balances[uid] === undefined) {
      data.balances[uid] = 0;
    }

    writeDb(data);
  },

  deleteUser: (userId: string | number) => {
    const uid = String(userId || '').trim();
    if (!uid) return;
    const data = readDb();

    if (data.usernames) delete data.usernames[uid];
    if (data.balances) delete data.balances[uid];
    if (data.bonusBalances) delete data.bonusBalances[uid];
    if (data.bonusQueues) delete data.bonusQueues[uid];
    if (data.wageringTargets) delete data.wageringTargets[uid];
    if (data.wageringProgress) delete data.wageringProgress[uid];
    if (data.referrals) delete data.referrals[uid];
    if (data.phoneNumbers) delete data.phoneNumbers[uid];
    if (data.welcomeBonusClaimed) delete data.welcomeBonusClaimed[uid];
    if (data.firstDepositClaimed) delete data.firstDepositClaimed[uid];
    if (data.leaderboard) delete data.leaderboard[uid];
    if (data.activeRoundCards) delete data.activeRoundCards[uid];

    if (Array.isArray(data.telegramChatIds)) {
      data.telegramChatIds = data.telegramChatIds.filter(id => String(id) !== uid);
    }

    writeDb(data);
  },

  getAllUsers: () => {
    const data = readDb();
    const txUsernames: Record<string, string> = {};
    const txIds: string[] = [];

    (data.transactions || []).forEach((tx: any) => {
      const uid = String(tx?.userId || '');
      if (uid) {
        txIds.push(uid);
        if (tx.username && !txUsernames[uid]) {
          txUsernames[uid] = String(tx.username);
        }
      }
    });

    const allIds = new Set<string>([
      ...Object.keys(data.balances || {}),
      ...Object.keys(data.usernames || {}),
      ...Object.keys(data.phoneNumbers || {}),
      ...Object.keys(data.bonusQueues || {}),
      ...Object.keys(data.referrals || {}),
      ...Object.keys(data.welcomeBonusClaimed || {}),
      ...txIds
    ]);

    return Array.from(allIds)
      .filter(uid => uid && !uid.startsWith('Demo_'))
      .map(uid => {
        const mainBal = Number(data.balances?.[uid]) || 0;
        const bonusBal = db.getBonusBalance(uid);
        const uname = data.usernames?.[uid] || txUsernames[uid] || `User_${uid.slice(-4)}`;
        return {
          id: uid,
          userId: uid,
          username: uname,
          phoneNumber: data.phoneNumbers?.[uid] || '',
          balance: mainBal,
          mainBalance: mainBal,
          bonusBalance: bonusBal,
          cards: (data.activeRoundCards?.[uid] || []).length
        };
      });
  },

  registerReferral: (newUserId: string | number, referrerId: string | number): boolean => {
    const newUid = String(newUserId);
    const refUid = String(referrerId);
    const data = readDb();
    if (newUid === refUid || data.referrals[newUid]?.referredBy) return false;
    if (!data.referrals[newUid]) data.referrals[newUid] = { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    data.referrals[newUid].referredBy = refUid;
    if (!data.referrals[refUid]) data.referrals[refUid] = { inviteCount: 0, totalBonusEarned: 0, invitees: [] };
    if (!data.referrals[refUid].invitees.includes(newUid)) {
      const reward = Number(data.settings.referralBonusAmount) || 20;
      data.referrals[refUid].invitees.push(newUid);
      data.referrals[refUid].inviteCount = (data.referrals[refUid].inviteCount || 0) + 1;
      data.referrals[refUid].totalBonusEarned = (data.referrals[refUid].totalBonusEarned || 0) + reward;
      writeDb(data);
      db.addBonusBalance(refUid, reward);
      return true;
    }
    writeDb(data);
    return true;
  },

  getUserProfile: (userId: string | number) => {
    const uid = String(userId);
    const data = readDb();
    const wagering = db.getWageringInfo(uid);
    const referral = db.getReferralStats(uid);
    return {
      userId: uid,
      phoneNumber: data.phoneNumbers?.[uid] || '',
      mainBalance: Number(data.balances[uid]) || 0,
      bonusBalance: db.getBonusBalance(uid),
      bonusQueue: data.bonusQueues?.[uid] || [],
      wagering: {
        target: wagering.target,
        progress: wagering.progress,
        remaining: wagering.remaining,
        queuedCount: wagering.queuedCount || 0
      },
      referral: {
        inviteCount: referral.inviteCount,
        totalBonusEarned: referral.totalBonusEarned,
        rewardPerInvite: data.settings.referralBonusAmount
      }
    };
  },

  getSettings: () => readDb().settings || DEFAULT_DATA.settings,
  saveSettings: (
    lobbyDuration: number,
    cardPrice: number,
    minCardsToStart: number,
    systemPercentage: number,
    ballCalloutSpeed: number,
    referralBonusAmount?: number,
    wageringMultiplier?: number,
    extra?: Partial<StoredData['settings']>
  ) => {
    const data = readDb();
    const prev = data.settings || DEFAULT_DATA.settings;
    data.settings = {
      ...prev,
      lobbyDuration: Number(lobbyDuration),
      cardPrice: Number(cardPrice),
      minCardsToStart: Number(minCardsToStart),
      systemPercentage: Number(systemPercentage),
      ballCalloutSpeed: Number(ballCalloutSpeed),
      referralBonusAmount:
        referralBonusAmount !== undefined ? Number(referralBonusAmount) : prev.referralBonusAmount || 20,
      wageringMultiplier:
        wageringMultiplier !== undefined ? Number(wageringMultiplier) : prev.wageringMultiplier || 3,
      minDeposit: extra?.minDeposit !== undefined ? Number(extra.minDeposit) : prev.minDeposit ?? 50,
      minWithdrawal: extra?.minWithdrawal !== undefined ? Number(extra.minWithdrawal) : prev.minWithdrawal ?? 100,
      welcomeBonusAmount:
        extra?.welcomeBonusAmount !== undefined ? Number(extra.welcomeBonusAmount) : prev.welcomeBonusAmount ?? 0,
      firstDepositBonusPercent:
        extra?.firstDepositBonusPercent !== undefined
          ? Number(extra.firstDepositBonusPercent)
          : prev.firstDepositBonusPercent ?? 0,
      happyHourEnabled:
        extra?.happyHourEnabled !== undefined ? Boolean(extra.happyHourEnabled) : Boolean(prev.happyHourEnabled),
      happyHourBonusPercent:
        extra?.happyHourBonusPercent !== undefined
          ? Number(extra.happyHourBonusPercent)
          : prev.happyHourBonusPercent ?? 0,
      botCount:
        extra?.botCount !== undefined
          ? Math.min(10, Math.max(0, Math.floor(Number(extra.botCount))))
          : prev.botCount ?? 0,
      botWinInterval:
        extra?.botWinInterval !== undefined
          ? Math.max(0, Math.floor(Number(extra.botWinInterval)))
          : prev.botWinInterval ?? 10
    };
    writeDb(data);
  },

  getPaymentAccounts: () => readDb().paymentAccounts || [],
  savePaymentAccounts: (accounts: any[]) => {
    const data = readDb();
    data.paymentAccounts = accounts;
    writeDb(data);
  },
  getTransactions: () => readDb().transactions || [],
  addTransaction: (tx: any) => {
    const data = readDb();
    data.transactions.unshift(tx);
    writeDb(data);
  },
  deleteTransaction: (id: string) => {
    const data = readDb();
    data.transactions = (data.transactions || []).filter((t: any) => String(t.id) !== String(id));
    writeDb(data);
  },
  updateTransactionStatus: (id: string, status: 'APPROVED' | 'REJECTED') => {
    const data = readDb();
    const tx = data.transactions.find((t: any) => String(t.id) === String(id));
    if (tx) {
      tx.status = status;
      writeDb(data);
    }
    return tx;
  },
  getActiveCards: (userId: string | number) => readDb().activeRoundCards[String(userId)] || [],
  setActiveCards: (userId: string | number, cards: number[]) => {
    const data = readDb();
    data.activeRoundCards[String(userId)] = cards;
    writeDb(data);
  },
  clearAllActiveCards: () => {
    const data = readDb();
    data.activeRoundCards = {};
    writeDb(data);
  },
  getAllActiveCardsCount: () => {
    const data = readDb();
    let count = 0;
    Object.values(data.activeRoundCards).forEach((arr: any) => {
      count += arr.length;
    });
    return count;
  },
  addHouseProfit: (amount: number) => {
    const data = readDb();
    const safeCurrent = Number(data.houseProfit) || 0;
    const safeAmount = Number(amount) || 0;
    data.houseProfit = safeCurrent + safeAmount;
    writeDb(data);
  },
  saveChatId: (chatId: number) => {
    const data = readDb();
    if (!data.telegramChatIds) data.telegramChatIds = [];
    if (!data.telegramChatIds.includes(chatId)) {
      data.telegramChatIds.push(chatId);
      writeDb(data);
    }
  },
  getAllChatIds: () => readDb().telegramChatIds || [],
  getStats: () => {
    const data = readDb();
    const totalUsers = db.getAllUsers().length;
    let depToday = 0,
      withToday = 0,
      depAll = 0,
      withAll = 0;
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
    return { totalUsers, depToday, withToday, depAll, withAll, houseProfit: Number(data.houseProfit) || 0 };
  }
};
