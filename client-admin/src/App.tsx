import { useState, useEffect } from 'react';
import { Users, DollarSign, Clock, RotateCcw, Settings, CreditCard, Plus, Trash2, Check, X, History, TrendingUp } from 'lucide-react';

const API_BASE = 'https://hagere-bingo-server.onrender.com';

export default function AdminApp() {
  const [activeTab, setActiveTab] = useState<'DASHBOARD' | 'HISTORY'>('DASHBOARD');
  
  const [stats, setStats] = useState({ 
    activePlayers: 0, totalPool: 0, remainingTime: 60, cardPrice: 10,
    totalUsers: 0, depToday: 0, withToday: 0, depAll: 0, withAll: 0 
  });
  const [players, setPlayers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<any[]>([]);

  const [lobbyDuration, setLobbyDuration] = useState(60);
  const [stakePerCard, setStakePerCard] = useState(10);
  const [minCards, setMinCards] = useState(2);
  
  const [newAccount, setNewAccount] = useState({ type: 'DEPOSIT', provider: '', accountNumber: '', accountName: '', instructions: '' });
  const [viewImage, setViewImage] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [statsRes, playersRes, txRes, histRes, payRes, cfgRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/stats`),
        fetch(`${API_BASE}/api/admin/players`),
        fetch(`${API_BASE}/api/admin/transactions/pending`),
        fetch(`${API_BASE}/api/admin/transactions/history`),
        fetch(`${API_BASE}/api/payment-methods`),
        fetch(`${API_BASE}/api/admin/config`),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (playersRes.ok) setPlayers((await playersRes.json()).players || []);
      if (txRes.ok) setTransactions((await txRes.json()).transactions || []);
      if (histRes.ok) setHistory((await histRes.json()).transactions || []);
      if (payRes.ok) setPaymentAccounts((await payRes.json()).accounts || []);
      if (cfgRes.ok) {
        const d = await cfgRes.json();
        setLobbyDuration(d.lobbyDuration);
        setStakePerCard(d.cardPrice);
        setMinCards(d.minCardsToStart || 2);
      }
    } catch (e) { console.error('Data error:', e); }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/api/admin/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          lobbyDuration: Number(lobbyDuration), 
          cardPrice: Number(stakePerCard), 
          minCardsToStart: Number(minCards) 
        }),
      });
      if (res.ok) {
        alert('Game Settings Saved Successfully!');
        loadData();
      } else {
        alert('Failed to save settings to the server.');
      }
    } catch (err) {
      alert('Network error while saving settings.');
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/api/admin/payment-methods`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAccount),
      });
      if (res.ok) {
        setNewAccount({ type: 'DEPOSIT', provider: '', accountNumber: '', accountName: '', instructions: '' });
        loadData();
        alert('Payment method added successfully!');
      } else {
        alert('Failed to add account.');
      }
    } catch (err) {
      alert('Network error while adding account.');
    }
  };

  const handleDeleteAccount = async (id: string) => {
    if (confirm('Delete this payment method?')) {
      await fetch(`${API_BASE}/api/admin/payment-methods/${id}`, { method: 'DELETE' });
      loadData();
    }
  };

  const handleTxAction = async (id: string, action: 'approve' | 'reject') => {
    await fetch(`${API_BASE}/api/admin/transactions/${id}/${action}`, { method: 'POST' });
    loadData();
  };

  return (
    <div className="min-h-screen bg-[#0A0D14] text-white p-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* HEADER & TABS */}
        <div className="flex justify-between items-center bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
          <div className="flex items-center space-x-6">
            <div>
              <h1 className="text-xl font-black text-amber-400 tracking-wide">GOJJO BINGO ADMIN</h1>
              <p className="text-xs text-gray-400">Live Control Center</p>
            </div>
            <div className="flex space-x-2">
              <button onClick={() => setActiveTab('DASHBOARD')} className={`px-4 py-2 rounded font-bold text-sm ${activeTab === 'DASHBOARD' ? 'bg-amber-500 text-black' : 'text-gray-400 hover:bg-gray-800'}`}>Live Dashboard</button>
              <button onClick={() => setActiveTab('HISTORY')} className={`px-4 py-2 rounded font-bold text-sm ${activeTab === 'HISTORY' ? 'bg-amber-500 text-black' : 'text-gray-400 hover:bg-gray-800'}`}>Reports & History</button>
            </div>
          </div>
          <button onClick={() => { if(confirm('Reset Room?')) fetch(`${API_BASE}/api/admin/room/reset`, { method: 'POST' }); }} className="px-3 py-2 bg-red-600/20 text-red-400 border border-red-500/30 rounded-lg font-bold flex items-center space-x-2">
            <RotateCcw className="w-4 h-4" /> <span>Force Reset Room</span>
          </button>
        </div>

        {activeTab === 'DASHBOARD' ? (
          <>
            {/* LIVE METRICS */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <div className="flex items-center space-x-3 text-emerald-400">
                  <Users className="w-5 h-5" />
                  <span className="text-xs font-bold text-gray-400 uppercase">Active Players</span>
                </div>
                <p className="text-2xl font-black mt-2">{stats.activePlayers}</p>
              </div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <div className="flex items-center space-x-3 text-amber-400">
                  <DollarSign className="w-5 h-5" />
                  <span className="text-xs font-bold text-gray-400 uppercase">Pot Pool</span>
                </div>
                <p className="text-2xl font-black mt-2">{stats.totalPool} ETB</p>
              </div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <div className="flex items-center space-x-3 text-blue-400">
                  <Clock className="w-5 h-5" />
                  <span className="text-xs font-bold text-gray-400 uppercase">Lobby Countdown</span>
                </div>
                <p className="text-2xl font-black mt-2">{stats.remainingTime}s</p>
              </div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <div className="flex items-center space-x-3 text-purple-400">
                  <Users className="w-5 h-5" />
                  <span className="text-xs font-bold text-gray-400 uppercase">Total Users</span>
                </div>
                <p className="text-2xl font-black mt-2">{stats.totalUsers}</p>
              </div>
            </div>

            {/* SETTINGS (Wrapped in form to fix browser issues) */}
            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-4">
              <div className="flex items-center space-x-2 text-amber-400">
                <Settings className="w-4 h-4" />
                <h2 className="text-sm font-black uppercase tracking-wider">Game Room Controls</h2>
              </div>
              <form onSubmit={handleSaveSettings} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label htmlFor="lobbyDuration" className="text-xs text-gray-400 block mb-1">Lobby Countdown (Secs)</label>
                  <input id="lobbyDuration" name="lobbyDuration" type="number" value={lobbyDuration} onChange={(e) => setLobbyDuration(Number(e.target.value))} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label htmlFor="stakePerCard" className="text-xs text-gray-400 block mb-1">Stake / Card Price (ETB)</label>
                  <input id="stakePerCard" name="stakePerCard" type="number" value={stakePerCard} onChange={(e) => setStakePerCard(Number(e.target.value))} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label htmlFor="minCards" className="text-xs text-gray-400 block mb-1">Minimum Cards to Start</label>
                  <input id="minCards" name="minCards" type="number" value={minCards} onChange={(e) => setMinCards(Number(e.target.value))} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg px-3 py-2 text-sm text-white" />
                </div>
                <button type="submit" className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-lg text-sm">
                  Apply Settings
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* PENDING TRANSACTIONS */}
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-3">
                <h2 className="text-sm font-black text-gray-300 uppercase tracking-wider">Pending Cashier Requests</h2>
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="p-3 bg-[#0E131F] border border-[#1E293B] rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>{tx.type}</span>
                        <span className="font-bold text-white ml-2">{tx.amount} ETB</span>
                        <p className="text-[11px] text-gray-400 mt-1">User: <strong className="text-white">{tx.username}</strong> | Ref: <span className="font-mono text-amber-300">{tx.transactionRef || tx.accountDetails}</span></p>
                      </div>
                      <div className="flex items-center space-x-2">
                        {tx.screenshot && (
                          <button onClick={() => setViewImage(tx.screenshot)} className="px-2 py-1.5 bg-blue-500/20 text-blue-400 rounded font-bold">Proof</button>
                        )}
                        <button onClick={() => handleTxAction(tx.id, 'approve')} className="p-1.5 bg-emerald-500 hover:bg-emerald-600 text-black rounded"><Check className="w-4 h-4" /></button>
                        <button onClick={() => handleTxAction(tx.id, 'reject')} className="p-1.5 bg-red-500 hover:bg-red-600 text-white rounded"><X className="w-4 h-4" /></button>
                      </div>
                    </div>
                  ))}
                  {transactions.length === 0 && <p className="text-center text-gray-500 py-6 text-xs">No pending transactions</p>}
                </div>
              </div>
              
              {/* PLAYERS LIST */}
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-3">
                <h2 className="text-sm font-black text-gray-300 uppercase tracking-wider">Connected Players</h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#0E131F] text-gray-400">
                    <tr><th className="p-2">Player</th><th className="p-2">Balance</th><th className="p-2">Active Cards</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]">
                    {players.map((p) => (
                      <tr key={p.id}>
                        <td className="p-2 font-bold text-white">{p.username}</td>
                        <td className="p-2 text-emerald-400 font-mono font-bold">{p.balance} ETB</td>
                        <td className="p-2 font-bold text-amber-400">{p.cards || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* PAYMENT ACCOUNTS */}
            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-4">
              <h2 className="text-sm font-black text-amber-400 uppercase tracking-wider">Manage Payment Accounts</h2>
              <form onSubmit={handleCreateAccount} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end text-xs mb-4">
                <div><label htmlFor="accType" className="text-gray-400 block mb-1">Type</label><select id="accType" name="accType" value={newAccount.type} onChange={(e) => setNewAccount({ ...newAccount, type: e.target.value })} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"><option value="DEPOSIT">Deposit</option><option value="WITHDRAW">Withdraw</option></select></div>
                <div><label htmlFor="accProvider" className="text-gray-400 block mb-1">Provider</label><input id="accProvider" name="accProvider" placeholder="Telebirr / CBE" value={newAccount.provider} onChange={(e) => setNewAccount({ ...newAccount, provider: e.target.value })} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" required /></div>
                <div><label htmlFor="accNumber" className="text-gray-400 block mb-1">Account No.</label><input id="accNumber" name="accNumber" placeholder="0911..." value={newAccount.accountNumber} onChange={(e) => setNewAccount({ ...newAccount, accountNumber: e.target.value })} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white font-mono" required /></div>
                <div><label htmlFor="accName" className="text-gray-400 block mb-1">Account Name</label><input id="accName" name="accName" placeholder="Full Name" value={newAccount.accountName} onChange={(e) => setNewAccount({ ...newAccount, accountName: e.target.value })} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" /></div>
                <div><label htmlFor="accInstructions" className="text-gray-400 block mb-1">Instructions</label><input id="accInstructions" name="accInstructions" placeholder="Send money here..." value={newAccount.instructions} onChange={(e) => setNewAccount({ ...newAccount, instructions: e.target.value })} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" /></div>
                <button type="submit" className="p-2 bg-emerald-500 hover:bg-emerald-600 text-black font-bold rounded flex items-center justify-center space-x-1"><Plus className="w-4 h-4" /><span>Add Account</span></button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {paymentAccounts.map((acc) => (
                  <div key={acc.id} className="p-3 bg-[#0E131F] border border-[#1E293B] rounded-lg flex justify-between items-start text-xs">
                    <div>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${acc.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>{acc.type}</span>
                      <p className="font-bold text-white mt-1 text-sm">{acc.provider} <span className="font-mono text-emerald-400 ml-2">{acc.accountNumber}</span></p>
                      <p className="text-gray-400 mt-1">Instructions: {acc.instructions}</p>
                      <p className="text-gray-500">Name: {acc.accountName}</p>
                    </div>
                    <button onClick={() => handleDeleteAccount(acc.id)} className="p-1.5 bg-red-500/20 text-red-400 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* HISTORY TAB */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <h3 className="text-xs font-bold text-emerald-400 uppercase">Deposits Today</h3>
                <p className="text-2xl font-black mt-1">{stats.depToday} ETB</p>
                <p className="text-xs text-gray-500 mt-1">All Time: {stats.depAll} ETB</p>
              </div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <h3 className="text-xs font-bold text-amber-400 uppercase">Withdrawals Today</h3>
                <p className="text-2xl font-black mt-1">{stats.withToday} ETB</p>
                <p className="text-xs text-gray-500 mt-1">All Time: {stats.withAll} ETB</p>
              </div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <h3 className="text-xs font-bold text-blue-400 uppercase">Net Profit Today</h3>
                <p className="text-2xl font-black mt-1">{stats.depToday - stats.withToday} ETB</p>
                <p className="text-xs text-gray-500 mt-1">All Time: {stats.depAll - stats.withAll} ETB</p>
              </div>
            </div>

            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
              <h2 className="text-sm font-black text-gray-300 uppercase tracking-wider mb-4">Transaction History</h2>
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0E131F] text-gray-400">
                  <tr><th className="p-2">Date</th><th className="p-2">Type</th><th className="p-2">Player</th><th className="p-2">Amount</th><th className="p-2">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {history.map((tx) => (
                    <tr key={tx.id}>
                      <td className="p-2 text-gray-400">{new Date(tx.createdAt).toLocaleString()}</td>
                      <td className="p-2"><span className={`font-bold ${tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-amber-400'}`}>{tx.type}</span></td>
                      <td className="p-2 font-bold text-white">{tx.username}</td>
                      <td className="p-2 font-mono text-white">{tx.amount} ETB</td>
                      <td className="p-2"><span className={`font-bold ${tx.status === 'APPROVED' ? 'text-emerald-500' : 'text-red-500'}`}>{tx.status}</span></td>
                    </tr>
                  ))}
                  {history.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-gray-500">No past transactions found.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* IMAGE MODAL */}
        {viewImage && (
          <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4" onClick={() => setViewImage(null)}>
            <img src={viewImage} className="max-w-full max-h-[90vh] rounded-lg border border-gray-700" alt="Proof" />
          </div>
        )}
      </div>
    </div>
  );
}