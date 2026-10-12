// client-admin/src/App.tsx
import { useState, useEffect } from 'react';
import { 
  Shield, 
  RefreshCw, 
  ArrowDownLeft, 
  ArrowUpRight, 
  CheckCircle, 
  XCircle, 
  RotateCcw,
  Search,
  PlusCircle,
  CreditCard,
  Trash2,
  Building
} from 'lucide-react';

const API_BASE =
  typeof window !== 'undefined' && window.location.hostname === 'localhost'
    ? 'http://localhost:4000'
    : 'https://hagere-bingo-server.onrender.com';

interface PaymentAccount {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  provider: string;
  accountNumber: string;
  accountName: string;
  instructions?: string;
  isActive: boolean;
}

interface PendingTransaction {
  id: string | number;
  userId: number;
  username: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  paymentMethod: string;
  transactionRef?: string;
  accountDetails?: string;
  createdAt: string;
}

interface PlayerInfo {
  id: number;
  username: string;
  balance: number;
  status: string;
}

export default function AdminApp() {
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'PAYMENT_ACCOUNTS' | 'DEPOSITS' | 'WITHDRAWALS' | 'PLAYERS'>('OVERVIEW');
  const [stats, setStats] = useState({
    activePlayers: 0,
    totalPool: 0,
    currentRound: 'LOBBY',
    totalDepositsToday: 0,
    totalWithdrawalsToday: 0,
  });
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [transactions, setTransactions] = useState<PendingTransaction[]>([]);
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [playerSearch, setPlayerSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // New Payment Account Form
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [accType, setAccType] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [accProvider, setAccProvider] = useState('Telebirr');
  const [accNumber, setAccNumber] = useState('');
  const [accHolder, setAccHolder] = useState('');
  const [accInstructions, setAccInstructions] = useState('');
  const [submittingAccount, setSubmittingAccount] = useState(false);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      // 1. Fetch live stats
      const statsRes = await fetch(`${API_BASE}/api/admin/stats`).catch(() => null);
      if (statsRes && statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }

      // 2. Fetch payment methods
      const accountsRes = await fetch(`${API_BASE}/api/payment-methods`).catch(() => null);
      if (accountsRes && accountsRes.ok) {
        const data = await accountsRes.json();
        setPaymentAccounts(data.accounts || []);
      }

      // 3. Fetch pending transactions
      const txRes = await fetch(`${API_BASE}/api/admin/transactions/pending`).catch(() => null);
      if (txRes && txRes.ok) {
        const data = await txRes.json();
        setTransactions(data.transactions || []);
      }

      // 4. Fetch players
      const playersRes = await fetch(`${API_BASE}/api/admin/players`).catch(() => null);
      if (playersRes && playersRes.ok) {
        const data = await playersRes.json();
        setPlayers(data.players || []);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Poll room stats every 3 seconds to ensure connected player count updates live
  useEffect(() => {
    fetchAdminData();
    const interval = setInterval(() => {
      fetch(`${API_BASE}/api/admin/stats`)
        .then((res) => res.json())
        .then((data) => setStats(data))
        .catch(() => {});
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleAddPaymentAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accProvider || !accNumber) return;

    setSubmittingAccount(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/payment-methods`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: accType,
          provider: accProvider,
          accountNumber: accNumber,
          accountName: accHolder,
          instructions: accInstructions,
        }),
      });

      if (res.ok) {
        setIsAddAccountOpen(false);
        setAccNumber('');
        setAccHolder('');
        setAccInstructions('');
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to create payment account:', err);
    } finally {
      setSubmittingAccount(false);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    if (!window.confirm('Delete this payment method account?')) return;
    try {
      const res = await fetch(`${API_BASE}/api/admin/payment-methods/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setPaymentAccounts((prev) => prev.filter((a) => a.id !== id));
      }
    } catch (err) {
      console.error('Failed to delete payment account:', err);
    }
  };

  const handleTransactionAction = async (txId: string | number, action: 'APPROVE' | 'REJECT') => {
    try {
      const res = await fetch(`${API_BASE}/api/admin/transactions/${txId}/${action.toLowerCase()}`, {
        method: 'POST',
      });
      if (res.ok) {
        setTransactions((prev) => prev.filter((t) => t.id !== txId));
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to update transaction:', err);
    }
  };

  const handleResetRoom = async () => {
    if (!window.confirm('Forcibly reset room back to Lobby?')) return;
    try {
      await fetch(`${API_BASE}/api/admin/room/reset`, { method: 'POST' });
      fetchAdminData();
    } catch (err) {
      console.error('Failed to reset room:', err);
    }
  };

  const depositTransactions = transactions.filter((t) => t.type === 'DEPOSIT');
  const withdrawalTransactions = transactions.filter((t) => t.type === 'WITHDRAW');
  const filteredPlayers = players.filter((p) =>
    p.username.toLowerCase().includes(playerSearch.toLowerCase()) || p.id.toString().includes(playerSearch)
  );

  return (
    <div className="min-h-screen bg-[#0B0F15] text-white flex flex-col font-sans select-none">
      {/* HEADER */}
      <header className="h-16 bg-[#121824] border-b border-[#1E293B] px-6 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-black flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-wide text-white">GOJJO BINGO ADMIN</h1>
            <p className="text-xs text-gray-400">Management & Audit Control Portal</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={handleResetRoom}
            className="flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold transition active:scale-95"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Room</span>
          </button>

          <button
            onClick={fetchAdminData}
            disabled={loading}
            className="flex items-center space-x-2 px-4 py-2 bg-[#1E293B] hover:bg-[#2A374E] rounded-xl text-xs font-bold transition active:scale-95 border border-[#334155]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-500' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* TABS */}
      <div className="bg-[#0E131C] border-b border-[#1E293B] px-6 flex space-x-6 overflow-x-auto">
        <button
          onClick={() => setActiveTab('OVERVIEW')}
          className={`py-3 text-xs font-bold border-b-2 transition whitespace-nowrap ${
            activeTab === 'OVERVIEW' ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Overview
        </button>

        {/* PAYMENT ACCOUNTS TAB */}
        <button
          onClick={() => setActiveTab('PAYMENT_ACCOUNTS')}
          className={`py-3 text-xs font-bold border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
            activeTab === 'PAYMENT_ACCOUNTS' ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <Building className="w-3.5 h-3.5" />
          <span>Payment Accounts Setup</span>
          <span className="px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-[10px] font-black">
            {paymentAccounts.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('DEPOSITS')}
          className={`py-3 text-xs font-bold border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
            activeTab === 'DEPOSITS' ? 'border-emerald-500 text-emerald-400' : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <ArrowDownLeft className="w-3.5 h-3.5" />
          <span>Deposits</span>
          {depositTransactions.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-black text-[10px] font-black">
              {depositTransactions.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('WITHDRAWALS')}
          className={`py-3 text-xs font-bold border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
            activeTab === 'WITHDRAWALS' ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <ArrowUpRight className="w-3.5 h-3.5" />
          <span>Withdrawals</span>
          {withdrawalTransactions.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black">
              {withdrawalTransactions.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('PLAYERS')}
          className={`py-3 text-xs font-bold border-b-2 transition whitespace-nowrap ${
            activeTab === 'PLAYERS' ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Players Directory
        </button>
      </div>

      {/* CONTENT */}
      <main className="p-6 flex-1 overflow-y-auto space-y-6">
        {activeTab === 'OVERVIEW' && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
              <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Room Status</span>
              <div className="text-2xl font-black font-mono text-amber-400 mt-2">{stats.currentRound}</div>
            </div>
            <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
              <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Active Players</span>
              <div className="text-2xl font-black font-mono text-blue-400 mt-2">{stats.activePlayers}</div>
            </div>
            <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
              <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Current Pool</span>
              <div className="text-2xl font-black font-mono text-emerald-400 mt-2">
                {Number(stats.totalPool).toFixed(2)} ETB
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
              <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Configured Payment Methods</span>
              <div className="text-2xl font-black font-mono text-purple-400 mt-2">{paymentAccounts.length}</div>
            </div>
          </div>
        )}

        {/* PAYMENT ACCOUNTS SETUP */}
        {activeTab === 'PAYMENT_ACCOUNTS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black uppercase text-amber-400 tracking-wider">
                  Configured Bank & Mobile Money Accounts
                </h2>
                <p className="text-xs text-gray-400">
                  Accounts shown to players inside the client deposit and withdrawal screen
                </p>
              </div>
              <button
                onClick={() => setIsAddAccountOpen(true)}
                className="flex items-center space-x-2 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 rounded-xl text-black font-bold text-xs transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add Bank / Wallet Account</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {paymentAccounts.map((account) => (
                <div
                  key={account.id}
                  className="p-4 bg-[#0E131C] border border-[#1E293B] rounded-2xl flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-500/20 text-blue-400">
                        {account.type}
                      </span>
                      <h3 className="font-black text-sm text-white mt-1">{account.provider}</h3>
                    </div>
                    <button
                      onClick={() => handleDeleteAccount(account.id)}
                      className="p-1.5 text-gray-500 hover:text-red-400 transition"
                      title="Delete Method"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1 font-mono text-xs">
                    <p className="text-gray-400">
                      Account No: <span className="text-emerald-400 font-bold">{account.accountNumber}</span>
                    </p>
                    {account.accountName && (
                      <p className="text-gray-400">
                        Holder: <span className="text-white">{account.accountName}</span>
                      </p>
                    )}
                    {account.instructions && (
                      <p className="text-gray-500 text-[10px] font-sans pt-1 italic">
                        "{account.instructions}"
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DEPOSITS LIST */}
        {activeTab === 'DEPOSITS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <h2 className="text-sm font-black uppercase text-emerald-400 tracking-wider">
              Pending Deposits ({depositTransactions.length})
            </h2>
            {depositTransactions.length === 0 ? (
              <p className="text-xs text-gray-500 py-8 text-center">No deposits pending verification.</p>
            ) : (
              <div className="space-y-2">
                {depositTransactions.map((tx) => (
                  <div key={tx.id} className="p-3.5 bg-[#0E131C] border border-[#1E293B] rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-white">@{tx.username}</span>
                      <p className="text-gray-400 text-[11px] font-mono mt-0.5">
                        {tx.paymentMethod} • Ref: <span className="text-emerald-400">{tx.transactionRef || 'N/A'}</span>
                      </p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className="font-mono font-bold text-emerald-400 text-sm">+{tx.amount.toFixed(2)} ETB</span>
                      <button onClick={() => handleTransactionAction(tx.id, 'APPROVE')} className="p-1.5 bg-emerald-500 rounded-lg text-black font-bold">
                        <CheckCircle className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleTransactionAction(tx.id, 'REJECT')} className="p-1.5 bg-red-500/20 text-red-400 rounded-lg">
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* WITHDRAWALS LIST */}
        {activeTab === 'WITHDRAWALS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <h2 className="text-sm font-black uppercase text-amber-400 tracking-wider">
              Pending Withdrawals ({withdrawalTransactions.length})
            </h2>
            {withdrawalTransactions.length === 0 ? (
              <p className="text-xs text-gray-500 py-8 text-center">No cashouts pending payout.</p>
            ) : (
              <div className="space-y-2">
                {withdrawalTransactions.map((tx) => (
                  <div key={tx.id} className="p-3.5 bg-[#0E131C] border border-[#1E293B] rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-white">@{tx.username}</span>
                      <p className="text-gray-400 text-[11px] font-mono mt-0.5">
                        Destination: {tx.paymentMethod} • Acc: <span className="text-amber-400">{tx.accountDetails || tx.transactionRef || 'N/A'}</span>
                      </p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className="font-mono font-bold text-amber-400 text-sm">-{tx.amount.toFixed(2)} ETB</span>
                      <button onClick={() => handleTransactionAction(tx.id, 'APPROVE')} className="p-1.5 bg-emerald-500 rounded-lg text-black font-bold">
                        <CheckCircle className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleTransactionAction(tx.id, 'REJECT')} className="p-1.5 bg-red-500/20 text-red-400 rounded-lg">
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PLAYERS */}
        {activeTab === 'PLAYERS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase text-gray-300 tracking-wider">Players Directory</h2>
              <input
                type="text"
                placeholder="Search players..."
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                className="pl-3 pr-3 py-1.5 bg-[#0E131C] border border-[#222E44] rounded-xl text-xs text-white"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] text-gray-500 font-bold uppercase text-[10px]">
                    <th className="py-2 px-3">ID</th>
                    <th className="py-2 px-3">Username</th>
                    <th className="py-2 px-3">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60">
                  {filteredPlayers.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 px-3 font-mono text-gray-400">{p.id}</td>
                      <td className="py-2 px-3 font-bold">@{p.username}</td>
                      <td className="py-2 px-3 font-mono text-emerald-400">{Number(p.balance).toFixed(2)} ETB</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* ADD PAYMENT METHOD MODAL */}
      {isAddAccountOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121824] border border-[#1E293B] rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h3 className="font-bold text-sm text-white">Add Deposit / Withdrawal Account</h3>
              <button onClick={() => setIsAddAccountOpen(false)} className="text-gray-400 hover:text-white text-xs">
                Close
              </button>
            </div>

            <form onSubmit={handleAddPaymentAccount} className="space-y-3 text-xs">
              <div>
                <label className="text-gray-400 font-bold block mb-1">Account Category</label>
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as any)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                >
                  <option value="DEPOSIT">Deposit Account (Players send here)</option>
                  <option value="WITHDRAW">Withdrawal Method (Supported cashout)</option>
                </select>
              </div>

              <div>
                <label className="text-gray-400 font-bold block mb-1">Bank / Provider Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Telebirr, CBE, Bank of Abyssinia"
                  value={accProvider}
                  onChange={(e) => setAccProvider(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-gray-400 font-bold block mb-1">Account / Phone Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 0911223344 or 100012345678"
                  value={accNumber}
                  onChange={(e) => setAccNumber(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-gray-400 font-bold block mb-1">Account Holder Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Gojjo Entertainment / Abebe Kebede"
                  value={accHolder}
                  onChange={(e) => setAccHolder(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-gray-400 font-bold block mb-1">Instructions for Player</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Send transfer and paste transaction reference number"
                  value={accInstructions}
                  onChange={(e) => setAccInstructions(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                />
              </div>

              <button
                type="submit"
                disabled={submittingAccount}
                className="w-full py-2.5 rounded-xl font-bold bg-amber-500 hover:bg-amber-600 text-black transition"
              >
                {submittingAccount ? 'Saving...' : 'Save Payment Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}