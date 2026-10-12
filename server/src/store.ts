// server/src/store.ts
import fs from 'fs';
import path from 'path';

const DB_FILE = path.join(__dirname, '..', 'data_store.json');

export interface StoredData {
  balances: Record<string, number>;
  settings: {
    lobbyDuration: number;
    cardPrice: number;
  };
  paymentAccounts: Array<{
    id: string;
    type: 'DEPOSIT' | 'WITHDRAW';
    provider: string;
    accountNumber: string;
    accountName: string;
    instructions?: string;
    isActive: boolean;
  }>;
  transactions: Array<{
    id: string;
    userId: string;
    username: string;
    type: 'DEPOSIT' | 'WITHDRAW';
    amount: number;
    paymentMethod: string;
    transactionRef?: string;
    accountDetails?: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    createdAt: string;
  }>;
}

const DEFAULT_DATA: StoredData = {
  balances: {},
  settings: {
    lobbyDuration: 60,
    cardPrice: 10,
  },
  paymentAccounts: [
    {
      id: '1',
      type: 'DEPOSIT',
      provider: 'Telebirr',
      accountNumber: '0911000000',
      accountName: 'Gojjo Entertainment',
      instructions: 'Send money and paste reference receipt ID.',
      isActive: true,
    },
    {
      id: '2',
      type: 'DEPOSIT',
      provider: 'CBE Birr',
      accountNumber: '1000123456789',
      accountName: 'Gojjo Entertainment',
      instructions: 'Send via mobile banking and paste transfer ref.',
      isActive: true,
    },
    {
      id: '3',
      type: 'WITHDRAW',
      provider: 'Telebirr',
      accountNumber: 'Cashier Phone',
      accountName: 'Gojjo Cashier',
      instructions: 'Enter your 10-digit Telebirr registered phone number.',
      isActive: true,
    },
  ],
  transactions: [],
};

function readDb(): StoredData {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DATA, null, 2), 'utf8');
      return DEFAULT_DATA;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(raw) as StoredData;
  } catch (err) {
    console.error('DB read error:', err);
    return DEFAULT_DATA;
  }
}

function writeDb(data: StoredData): void {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('DB write error:', err);
  }
}

export const db = {
  getBalance: (userId: string | number): number => {
    const data = readDb();
    const key = String(userId);
    return typeof data.balances[key] === 'number' ? data.balances[key] : 0;
  },

  setBalance: (userId: string | number, amount: number): number => {
    const data = readDb();
    const key = String(userId);
    const validAmount = Math.max(0, Number(amount) || 0);
    data.balances[key] = validAmount;
    writeDb(data);
    return validAmount;
  },

  getSettings: () => {
    const data = readDb();
    return data.settings || DEFAULT_DATA.settings;
  },

  saveSettings: (lobbyDuration: number, cardPrice: number) => {
    const data = readDb();
    data.settings = {
      lobbyDuration: Math.max(5, Number(lobbyDuration) || 60),
      cardPrice: Math.max(1, Number(cardPrice) || 10),
    };
    writeDb(data);
    return data.settings;
  },

  getPaymentAccounts: () => {
    const data = readDb();
    return data.paymentAccounts || DEFAULT_DATA.paymentAccounts;
  },

  savePaymentAccounts: (accounts: StoredData['paymentAccounts']) => {
    const data = readDb();
    data.paymentAccounts = accounts;
    writeDb(data);
  },

  getTransactions: () => {
    const data = readDb();
    return data.transactions || [];
  },

  addTransaction: (tx: StoredData['transactions'][0]) => {
    const data = readDb();
    data.transactions.unshift(tx);
    writeDb(data);
  },

  updateTransactionStatus: (id: string, status: 'APPROVED' | 'REJECTED') => {
    const data = readDb();
    const tx = data.transactions.find((t) => String(t.id) === String(id));
    if (tx) {
      tx.status = status;
      writeDb(data);
    }
    return tx;
  },
};