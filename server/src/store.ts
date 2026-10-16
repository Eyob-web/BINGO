import fs from 'fs';
import path from 'path';

const DB_FILE = path.join(__dirname, '..', 'data_store.json');

export interface StoredData {
  balances: Record<string, number>;
  settings: { lobbyDuration: number; cardPrice: number; minCardsToStart: number; systemPercentage: number; ballCalloutSpeed: number; };
  paymentAccounts: Array<any>;
  transactions: Array<any>;
  activeRoundCards: Record<string, number[]>;
  houseProfit: number;
}

const DEFAULT_DATA: StoredData = {
  balances: {},
  settings: { lobbyDuration: 60, cardPrice: 10, minCardsToStart: 2, systemPercentage: 10, ballCalloutSpeed: 3000 },
  paymentAccounts: [],
  transactions: [],
  activeRoundCards: {},
  houseProfit: 0,
};

function readDb(): StoredData {
  try {
    if (!fs.existsSync(DB_FILE)) return DEFAULT_DATA;
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    if (!raw) return DEFAULT_DATA;
    const data = JSON.parse(raw);
    if (!data.activeRoundCards) data.activeRoundCards = {};
    if (!data.paymentAccounts) data.paymentAccounts = [];
    if (!data.transactions) data.transactions = [];
    if (!data.settings) data.settings = DEFAULT_DATA.settings;
    if (typeof data.houseProfit !== 'number') data.houseProfit = 0;
    if (!data.balances) data.balances = {};
    return data;
  } catch { return DEFAULT_DATA; }
}

function writeDb(data: StoredData): void {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

export const db = {
  getBalance: (userId: string | number) => Number(readDb().balances[String(userId)]) || 0,
  setBalance: (userId: string | number, amount: number) => {
    const data = readDb();
    data.balances[String(userId)] = Math.max(0, amount);
    writeDb(data);
  },
  getSettings: () => readDb().settings || DEFAULT_DATA.settings,
  saveSettings: (lobbyDuration: number, cardPrice: number, minCardsToStart: number, systemPercentage: number, ballCalloutSpeed: number) => {
    const data = readDb();
    data.settings = { lobbyDuration: Number(lobbyDuration), cardPrice: Number(cardPrice), minCardsToStart: Number(minCardsToStart), systemPercentage: Number(systemPercentage), ballCalloutSpeed: Number(ballCalloutSpeed) };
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
  updateTransactionStatus: (id: string, status: 'APPROVED' | 'REJECTED') => {
    const data = readDb();
    const tx = data.transactions.find((t: any) => String(t.id) === String(id));
    if (tx) { tx.status = status; writeDb(data); }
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
      Object.values(data.activeRoundCards).forEach((arr: any) => { count += arr.length; });
      return count;
  },
  addHouseProfit: (amount: number) => {
    const data = readDb();
    data.houseProfit += amount;
    writeDb(data);
  },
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