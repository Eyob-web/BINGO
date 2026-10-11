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
  Filter
} from 'lucide-react';

const API_BASE =
  typeof window !== 'undefined' && window.location.hostname === 'localhost'
    ? 'http://localhost:4000'
    : 'https://hagere-bingo-server.onrender.com';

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
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'DEPOSITS' | 'WITHDRAWALS' | 'PLAYERS'>('OVERVIEW');
  const [stats, setStats] = useState({
    activePlayers: 0,
    totalPool: 0,
    currentRound: 'LOBBY',
    totalDepositsToday: 0,
    totalWithdrawalsToday: 0,
  });
  const [transactions, setTransactions] = useState<PendingTransaction[]>([]);
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [playerSearch, setPlayerSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | number | null>(null);

  // Modal State for Manual Deposit / Withdrawal
  const [modalType, setModalType] = useState<'NONE' | 'ADD_DEPOSIT' | 'ADD_WITHDRAWAL'>('NONE');
  const [formUserId, setFormUserId] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formMethod, setFormMethod] = useState('Telebirr');
  const [formRef, setFormRef] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const statsRes = await fetch(`${API_BASE}/api/admin/stats`).catch(() => null);
      if (statsRes && statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }

      const txRes = await fetch(`${API_BASE}/api/admin/transactions/pending`).catch(() => null);
      if (txRes && txRes.ok) {
        const txData = await txRes.json();
        setTransactions(txData.transactions || []);
      }

      const playersRes = await fetch(`${API_BASE}/api/admin/players`).catch(() => null);
      if (playersRes && playersRes.ok) {
        const playersData = await playersRes.json();
        setPlayers(playersData.players || []);
      }
    } catch (err) {
      console.error('Failed to load admin dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleTransactionAction = async (txId: string | number, action: 'APPROVE' | 'REJECT') => {
    setActionLoading(txId);
    try {
      const res = await fetch(`${API_BASE}/api/admin/transactions/${txId}/${action.toLowerCase()}`, {
        method: 'POST',
      });
      if (res.ok) {
        setTransactions((prev) => prev.filter((t) => t.id !== txId));
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to process transaction:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleManualTransactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formUserId || !formAmount || Number(formAmount) <= 0) {
      alert('Please provide a valid User ID and Amount.');
      return;
    }

    setFormSubmitting(true);
    const endpoint =
      modalType === 'ADD_DEPOSIT'
        ? `${API_BASE}/api/admin/deposit/manual`
        : `${API_BASE}/api/admin/withdraw/manual`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: Number(formUserId),
          amount: Number(formAmount),
          paymentMethod: formMethod,
          reference: formRef,
        }),
      });

      if (res.ok) {
        setModalType('NONE');
        setFormUserId('');
        setFormAmount('');
        setFormRef('');
        fetchAdminData();
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.message || 'Operation failed on server.');
      }
    } catch (err) {
      console.error('Failed to submit manual transaction:', err);
      alert('Network error connecting to backend.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleResetRoom = async () => {
    if (!window.confirm('Are you sure you want to forcibly reset the bingo room back to Lobby?')) return;
    try {
      await fetch(`${API_BASE}/api/admin/room/reset`, { method: 'POST' });
      fetchAdminData();
    } catch (err) {
      console.error('Failed to reset bingo room:', err);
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
            <p className="text-xs text-gray-400">Transactions & Player Financial Hub</p>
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

      {/* NAVIGATION TABS */}
      <div className="bg-[#0E131C] border-b border-[#1E293B] px-6 flex space-x-6">
        <button
          onClick={() => setActiveTab('OVERVIEW')}
          className={`py-3 text-xs font-bold border-b-2 transition ${
            activeTab === 'OVERVIEW'
              ? 'border-amber-500 text-amber-400'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Overview
        </button>

        {/* DEPOSITS TAB */}
        <button
          onClick={() => setActiveTab('DEPOSITS')}
          className={`py-3 text-xs font-bold border-b-2 transition flex items-center space-x-2 ${
            activeTab === 'DEPOSITS'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-gray-400 hover:text-white'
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

        {/* WITHDRAWALS TAB */}
        <button
          onClick={() => setActiveTab('WITHDRAWALS')}
          className={`py-3 text-xs font-bold border-b-2 transition flex items-center space-x-2 ${
            activeTab === 'WITHDRAWALS'
              ? 'border-amber-500 text-amber-400'
              : 'border-transparent text-gray-400 hover:text-white'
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
          className={`py-3 text-xs font-bold border-b-2 transition ${
            activeTab === 'PLAYERS'
              ? 'border-amber-500 text-amber-400'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Players Directory
        </button>
      </div>

      {/* MAIN CONTENT AREA */}
      <main className="p-6 flex-1 overflow-y-auto space-y-6">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
                <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Room Status</span>
                <div className="text-2xl font-black font-mono text-amber-400 mt-2">
                  {stats.currentRound}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
                <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Active Players</span>
                <div className="text-2xl font-black font-mono text-blue-400 mt-2">
                  {stats.activePlayers}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
                <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Pending Deposits</span>
                <div className="text-2xl font-black font-mono text-emerald-400 mt-2">
                  {depositTransactions.length}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
                <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Pending Withdrawals</span>
                <div className="text-2xl font-black font-mono text-amber-400 mt-2">
                  {withdrawalTransactions.length}
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex gap-4">
              <button
                onClick={() => setModalType('ADD_DEPOSIT')}
                className="flex items-center space-x-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 rounded-xl text-black font-black text-xs transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add Manual Deposit</span>
              </button>
              <button
                onClick={() => setModalType('ADD_WITHDRAWAL')}
                className="flex items-center space-x-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 rounded-xl text-black font-black text-xs transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Process Manual Withdrawal</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: SEPARATE DEPOSITS TAB */}
        {activeTab === 'DEPOSITS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black uppercase text-emerald-400 tracking-wider">
                  Deposit Approvals & Submissions
                </h2>
                <p className="text-xs text-gray-400">Incoming user balance top-ups requiring manual verification</p>
              </div>
              <button
                onClick={() => setModalType('ADD_DEPOSIT')}
                className="flex items-center space-x-2 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 rounded-xl text-black font-bold text-xs transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add Deposit</span>
              </button>
            </div>

            {depositTransactions.length === 0 ? (
              <p className="text-xs text-gray-500 py-12 text-center">No deposit requests waiting for verification.</p>
            ) : (
              <div className="space-y-3">
                {depositTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-4 bg-[#0E131C] border border-[#1E293B] rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-500/20 text-emerald-400">
                          DEPOSIT
                        </span>
                        <span className="font-bold text-white text-sm">@{tx.username}</span>
                        <span className="text-gray-500 font-mono">(User ID: {tx.userId})</span>
                      </div>
                      <p className="text-gray-400 mt-1.5 font-mono text-[11px]">
                        Payment Method: <span className="text-white font-bold">{tx.paymentMethod}</span> | Reference No:{' '}
                        <span className="text-emerald-400 font-bold">{tx.transactionRef || 'N/A'}</span>
                      </p>
                    </div>

                    <div className="flex items-center space-x-4">
                      <span className="text-base font-black font-mono text-emerald-400">
                        +{Number(tx.amount).toFixed(2)} ETB
                      </span>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleTransactionAction(tx.id, 'APPROVE')}
                          disabled={actionLoading === tx.id}
                          className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 rounded-xl text-black font-bold transition active:scale-95"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Approve & Credit</span>
                        </button>
                        <button
                          onClick={() => handleTransactionAction(tx.id, 'REJECT')}
                          disabled={actionLoading === tx.id}
                          className="flex items-center space-x-1.5 px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-xl font-bold transition active:scale-95"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SEPARATE WITHDRAWALS TAB */}
        {activeTab === 'WITHDRAWALS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black uppercase text-amber-400 tracking-wider">
                  Withdrawal Requests & Payouts
                </h2>
                <p className="text-xs text-gray-400">Player cashout requests requiring admin payout settlement</p>
              </div>
              <button
                onClick={() => setModalType('ADD_WITHDRAWAL')}
                className="flex items-center space-x-2 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 rounded-xl text-black font-bold text-xs transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Process Payout</span>
              </button>
            </div>

            {withdrawalTransactions.length === 0 ? (
              <p className="text-xs text-gray-500 py-12 text-center">No withdrawal requests waiting for payout.</p>
            ) : (
              <div className="space-y-3">
                {withdrawalTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-4 bg-[#0E131C] border border-[#1E293B] rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-500/20 text-amber-400">
                          WITHDRAWAL
                        </span>
                        <span className="font-bold text-white text-sm">@{tx.username}</span>
                        <span className="text-gray-500 font-mono">(User ID: {tx.userId})</span>
                      </div>
                      <p className="text-gray-400 mt-1.5 font-mono text-[11px]">
                        Payout Destination: <span className="text-white font-bold">{tx.paymentMethod}</span> | Account / Phone:{' '}
                        <span className="text-amber-400 font-bold">{tx.accountDetails || tx.transactionRef || 'N/A'}</span>
                      </p>
                    </div>

                    <div className="flex items-center space-x-4">
                      <span className="text-base font-black font-mono text-amber-400">
                        -{Number(tx.amount).toFixed(2)} ETB
                      </span>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleTransactionAction(tx.id, 'APPROVE')}
                          disabled={actionLoading === tx.id}
                          className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 rounded-xl text-black font-bold transition active:scale-95"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Mark Paid & Settle</span>
                        </button>
                        <button
                          onClick={() => handleTransactionAction(tx.id, 'REJECT')}
                          disabled={actionLoading === tx.id}
                          className="flex items-center space-x-1.5 px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-xl font-bold transition active:scale-95"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Refund & Cancel</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PLAYERS */}
        {activeTab === 'PLAYERS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase text-gray-300 tracking-wider">
                Registered Players Directory
              </h2>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  type="text"
                  placeholder="Search username or ID..."
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-[#0E131C] border border-[#222E44] rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] text-gray-500 font-bold uppercase text-[10px]">
                    <th className="py-2.5 px-3">Player ID</th>
                    <th className="py-2.5 px-3">Username</th>
                    <th className="py-2.5 px-3">Wallet Balance</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60">
                  {filteredPlayers.map((player) => (
                    <tr key={player.id} className="hover:bg-[#182132]/40 transition">
                      <td className="py-2.5 px-3 font-mono text-gray-400">{player.id}</td>
                      <td className="py-2.5 px-3 font-bold text-white">@{player.username}</td>
                      <td className="py-2.5 px-3 font-mono text-emerald-400 font-bold">
                        {Number(player.balance).toFixed(2)} ETB
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-bold">
                          {player.status || 'Active'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredPlayers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-gray-500">
                        No registered players matching your query.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODAL: ADD MANUAL DEPOSIT OR WITHDRAWAL */}
      {modalType !== 'NONE' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121824] border border-[#1E293B] rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h3 className="font-bold text-sm text-white flex items-center space-x-2">
                <CreditCard className="w-4 h-4 text-amber-500" />
                <span>
                  {modalType === 'ADD_DEPOSIT' ? 'Add Deposit for Player' : 'Process Player Withdrawal'}
                </span>
              </h3>
              <button
                onClick={() => setModalType('NONE')}
                className="text-gray-400 hover:text-white text-xs font-bold"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleManualTransactionSubmit} className="space-y-3 text-xs">
              <div>
                <label className="text-gray-400 font-bold block mb-1">Player Telegram / User ID</label>
                <input
                  type="number"
                  required
                  placeholder="e.g. 104928172"
                  value={formUserId}
                  onChange={(e) => setFormUserId(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-gray-400 font-bold block mb-1">Amount (ETB)</label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="e.g. 100"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-gray-400 font-bold block mb-1">Payment Method</label>
                <select
                  value={formMethod}
                  onChange={(e) => setFormMethod(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="Telebirr">Telebirr</option>
                  <option value="CBE Birr">CBE Birr</option>
                  <option value="Commercial Bank of Ethiopia">Commercial Bank of Ethiopia</option>
                  <option value="Bank of Abyssinia">Bank of Abyssinia</option>
                  <option value="Awash Bank">Awash Bank</option>
                </select>
              </div>

              <div>
                <label className="text-gray-400 font-bold block mb-1">
                  {modalType === 'ADD_DEPOSIT' ? 'Deposit Reference / Receipt No.' : 'Destination Account / Phone No.'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. FT26081928 / 0911223344"
                  value={formRef}
                  onChange={(e) => setFormRef(e.target.value)}
                  className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className={`w-full py-2.5 rounded-xl font-black text-black transition ${
                    modalType === 'ADD_DEPOSIT'
                      ? 'bg-emerald-500 hover:bg-emerald-600'
                      : 'bg-amber-500 hover:bg-amber-600'
                  }`}
                >
                  {formSubmitting
                    ? 'Processing...'
                    : modalType === 'ADD_DEPOSIT'
                    ? 'Confirm & Credit Deposit'
                    : 'Confirm & Deduct Payout'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}