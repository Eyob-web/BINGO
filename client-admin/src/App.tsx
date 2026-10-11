// client-admin/src/App.tsx
import { useState, useEffect } from 'react';
import { 
  Shield, 
  RefreshCw, 
  Users, 
  ArrowDownLeft, 
  ArrowUpRight, 
  CheckCircle, 
  XCircle, 
  RotateCcw,
  Search,
  DollarSign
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
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'TRANSACTIONS' | 'PLAYERS'>('OVERVIEW');
  const [stats, setStats] = useState({
    activePlayers: 0,
    totalPool: 0,
    currentRound: 'LOBBY',
    totalDepositsToday: 0,
  });
  const [transactions, setTransactions] = useState<PendingTransaction[]>([]);
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [playerSearch, setPlayerSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | number | null>(null);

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

  const handleResetRoom = async () => {
    if (!window.confirm('Are you sure you want to forcibly reset the bingo room back to Lobby?')) return;
    try {
      await fetch(`${API_BASE}/api/admin/room/reset`, { method: 'POST' });
      fetchAdminData();
    } catch (err) {
      console.error('Failed to reset bingo room:', err);
    }
  };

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
        <button
          onClick={() => setActiveTab('TRANSACTIONS')}
          className={`py-3 text-xs font-bold border-b-2 transition flex items-center space-x-2 ${
            activeTab === 'TRANSACTIONS'
              ? 'border-amber-500 text-amber-400'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <span>Pending Transactions</span>
          {transactions.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black">
              {transactions.length}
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
          <>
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
                <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Current Pool</span>
                <div className="text-2xl font-black font-mono text-emerald-400 mt-2">
                  {Number(stats.totalPool).toFixed(2)} ETB
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B]">
                <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider">Today's Total Deposits</span>
                <div className="text-2xl font-black font-mono text-purple-400 mt-2">
                  {Number(stats.totalDepositsToday).toFixed(2)} ETB
                </div>
              </div>
            </div>

            {/* Quick Pending Transactions Card */}
            <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase text-gray-300 tracking-wider">
                  Recent Pending Approvals
                </h2>
                <button
                  onClick={() => setActiveTab('TRANSACTIONS')}
                  className="text-xs text-amber-400 font-bold hover:underline"
                >
                  View All ({transactions.length})
                </button>
              </div>

              {transactions.length === 0 ? (
                <p className="text-xs text-gray-500 py-6 text-center">No pending deposits or withdrawals.</p>
              ) : (
                <div className="space-y-2">
                  {transactions.slice(0, 5).map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3 bg-[#0E131C] border border-[#1E293B] rounded-xl flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center space-x-3">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                            tx.type === 'DEPOSIT'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-amber-500/10 text-amber-400'
                          }`}
                        >
                          {tx.type === 'DEPOSIT' ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-white">@{tx.username}</p>
                          <p className="text-[10px] text-gray-500 font-mono">
                            {tx.paymentMethod} • Ref: {tx.transactionRef || tx.accountDetails || 'N/A'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <span className="font-black font-mono text-emerald-400 text-sm">
                          {tx.amount.toFixed(2)} ETB
                        </span>
                        <button
                          onClick={() => handleTransactionAction(tx.id, 'APPROVE')}
                          disabled={actionLoading === tx.id}
                          className="p-1.5 bg-emerald-500 hover:bg-emerald-600 rounded-lg text-black transition"
                          title="Approve"
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleTransactionAction(tx.id, 'REJECT')}
                          disabled={actionLoading === tx.id}
                          className="p-1.5 bg-red-500 hover:bg-red-600 rounded-lg text-white transition"
                          title="Reject"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: TRANSACTIONS */}
        {activeTab === 'TRANSACTIONS' && (
          <div className="p-5 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-4">
            <h2 className="text-sm font-black uppercase text-gray-300 tracking-wider">
              Pending Deposits & Withdrawals
            </h2>
            {transactions.length === 0 ? (
              <p className="text-xs text-gray-500 py-12 text-center">No transactions awaiting approval.</p>
            ) : (
              <div className="space-y-3">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-4 bg-[#0E131C] border border-[#1E293B] rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            tx.type === 'DEPOSIT'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-amber-500/20 text-amber-400'
                          }`}
                        >
                          {tx.type}
                        </span>
                        <span className="font-bold text-white text-sm">@{tx.username}</span>
                        <span className="text-gray-500 font-mono">(User ID: {tx.userId})</span>
                      </div>
                      <p className="text-gray-400 mt-1.5 font-mono text-[11px]">
                        Payment Method: <span className="text-white">{tx.paymentMethod}</span> | Reference / Phone:{' '}
                        <span className="text-amber-400">{tx.transactionRef || tx.accountDetails || 'N/A'}</span>
                      </p>
                    </div>

                    <div className="flex items-center space-x-4">
                      <span className="text-base font-black font-mono text-emerald-400">
                        {tx.amount.toFixed(2)} ETB
                      </span>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleTransactionAction(tx.id, 'APPROVE')}
                          disabled={actionLoading === tx.id}
                          className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 rounded-xl text-black font-bold transition active:scale-95"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Approve</span>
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

        {/* TAB 3: PLAYERS */}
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
    </div>
  );
}