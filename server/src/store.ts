import fs from 'fs';
import path from 'path';

const DB_FILE = path.join(__dirname, '..', 'data_store.json');

export interface StoredData {
  balances: Record<string, number>;
  settings: { lobbyDuration: number; cardPrice: number; minCardsToStart: number; };
  paymentAccounts: Array<any>;
  transactions: Array<any>;
}

const DEFAULT_DATA: StoredData = {
  balances: {},
  settings: { lobbyDuration: 60, cardPrice: 10, minCardsToStart: 2 },
  paymentAccounts: [],
  transactions: [],
};

function readDb(): StoredData {
  try {
    if (!fs.existsSync(DB_FILE)) return DEFAULT_DATA;
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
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
  saveSettings: (lobbyDuration: number, cardPrice: number, minCardsToStart: number) => {
    const data = readDb();
    data.settings = { 
      lobbyDuration: Number(lobbyDuration), 
      cardPrice: Number(cardPrice), 
      minCardsToStart: Number(minCardsToStart) 
    };
    writeDb(data);
  },
  getPaymentAccounts: () => readDb().paymentAccounts || DEFAULT_DATA.paymentAccounts,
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
  }
};