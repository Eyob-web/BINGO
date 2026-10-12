// client-admin/src/App.tsx
import { useState, useEffect } from 'react';
import { 
  Users, 
  DollarSign, 
  Clock, 
  RotateCcw, 
  Settings, 
  CreditCard, 
  Plus, 
  Edit, 
  Trash2, 
  Check, 
  X,
  Save,
  Menu
} from 'lucide-react';

const API_BASE = 'https://hagere-bingo-server.onrender.com';

export default function AdminApp() {
  const [stats, setStats] = useState({
    activePlayers: 0,
    totalPool: 0,
    currentRound: 'LOBBY',
    remainingTime: 60,
    cardPrice: 10,
  });

  const [players, setPlayers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<any[]>([]);

  // Room Settings State
  const [lobbyDuration, setLobbyDuration] = useState(60);
  const [stakePerCard, setStakePerCard] = useState(10);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsStatus, setSettingsStatus] = useState<string | null>(null);

  // Edit Account State
  const [editingAccount, setEditingAccount] = useState<any | null>(null);

  // New Account State
  const [newAccount, setNewAccount] = useState({
    type: 'DEPOSIT',
    provider: 'Telebirr',
    accountNumber: '',
    accountName: '',
    instructions: '',
  });

  const loadData = async () => {
    try {
      const [statsRes, playersRes, txRes, payRes, cfgRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/stats`),
        fetch(`${API_BASE}/api/admin/players`),
        fetch(`${API_BASE}/api/admin/transactions/pending`),
        fetch(`${API_BASE}/api/payment-methods`),
        fetch(`${API_BASE}/api/admin/config`),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (playersRes.ok) {
        const d = await playersRes.json();
        setPlayers(d.players || []);
      }
      if (txRes.ok) {
        const d = await txRes.json();
        setTransactions(d.transactions || []);
      }
      if (payRes.ok) {
        const d = await payRes.json();
        setPaymentAccounts(d.accounts || []);
      }
      if (cfgRes.ok) {
        const d = await cfgRes.json();
        setLobbyDuration(d.lobbyDuration);
        setStakePerCard(d.cardPrice);
      }
    } catch (e) {
      console.error('Failed to load admin data:', e);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 2500);
    return () => clearInterval(interval);
  }, []);

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    setSettingsStatus(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lobbyDuration: Number(lobbyDuration),
          cardPrice: Number(stakePerCard),
        }),
      });
      if (res.ok) {
        setSettingsStatus('Settings applied successfully!');
        setTimeout(() => setSettingsStatus(null), 3000);
      }
    } catch (e) {
      setSettingsStatus('Error updating settings');
    } finally {
      setSettingsSaving(false);
      loadData();
    }
  };

  const handleResetRoom = async () => {
    if (confirm('Force reset room back to Lobby?')) {
      await fetch(`${API_BASE}/api/admin/room/reset`, { method: 'POST' });
      loadData();
    }
  };

  const handleTxAction = async (id: string, action: 'approve' | 'reject') => {
    await fetch(`${API_BASE}/api/admin/transactions/${id}/${action}`, { method: 'POST' });
    loadData();
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API_BASE}/api/admin/payment-methods`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newAccount),
    });
    setNewAccount({ type: 'DEPOSIT', provider: 'Telebirr', accountNumber: '', accountName: '', instructions: '' });
    loadData();
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;

    await fetch(`${API_BASE}/api/admin/payment-methods/${editingAccount.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editingAccount),
    });
    setEditingAccount(null);
    loadData();
  };

  const handleDeleteAccount = async (id: string) => {
    if (confirm('Delete this payment method?')) {
      await fetch(`${API_BASE}/api/admin/payment-methods/${id}`, { method: 'DELETE' });
      loadData();
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0D14] text-white p-3 sm:p-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* HEADER */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-[#111726] p-4 rounded-xl border border-[#1E293B] gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-amber-400 tracking-wide">GOJJO BINGO ADMIN</h1>
            <p className="text-xs text-gray-400">Cashier & Game Room Management Console</p>
          </div>
          <button
            onClick={handleResetRoom}
            className="w-full sm:w-auto flex items-center justify-center space-x-1.5 px-3 py-2 bg-red-600/20 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-600/30 text-xs font-bold transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Force Reset Room</span>
          </button>
        </div>

        {/* METRICS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="bg-[#111726] p-3 sm:p-4 rounded-xl border border-[#1E293B]">
            <div className="flex items-center space-x-2 text-emerald-400">
              <Users className="w-4 h-4" />
              <span className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase">Players</span>
            </div>
            <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{stats.activePlayers}</p>
          </div>

          <div className="bg-[#111726] p-3 sm:p-4 rounded-xl border border-[#1E293B]">
            <div className="flex items-center space-x-2 text-amber-400">
              <DollarSign className="w-4 h-4" />
              <span className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase">Pot Pool</span>
            </div>
            <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{stats.totalPool} ETB</p>
          </div>

          <div className="bg-[#111726] p-3 sm:p-4 rounded-xl border border-[#1E293B]">
            <div className="flex items-center space-x-2 text-blue-400">
              <Clock className="w-4 h-4" />
              <span className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase">Countdown</span>
            </div>
            <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{stats.remainingTime}s</p>
          </div>

          <div className="bg-[#111726] p-3 sm:p-4 rounded-xl border border-[#1E293B]">
            <div className="flex items-center space-x-2 text-purple-400">
              <CreditCard className="w-4 h-4" />
              <span className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase">Stake/Card</span>
            </div>
            <p className="text-xl sm:text-2xl font-black mt-1 sm:mt-2">{stats.cardPrice} ETB</p>
          </div>
        </div>

        {/* SETTINGS CARD */}
        <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-amber-400">
              <Settings className="w-4 h-4" />
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider">Live Game Settings</h2>
            </div>
            {settingsStatus && (
              <span className="text-xs text-emerald-400 font-bold">{settingsStatus}</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="text-[11px] text-gray-400 block mb-1">Lobby Duration (Seconds)</label>
              <input
                type="number"
                value={lobbyDuration}
                onChange={(e) => setLobbyDuration(Number(e.target.value))}
                className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg px-3 py-2 text-xs sm:text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-gray-400 block mb-1">Stake / Card Price (ETB)</label>
              <input
                type="number"
                value={stakePerCard}
                onChange={(e) => setStakePerCard(Number(e.target.value))}
                className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg px-3 py-2 text-xs sm:text-sm text-white font-mono"
              />
            </div>
            <button
              onClick={handleSaveSettings}
              disabled={settingsSaving}
              className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-lg text-xs sm:text-sm flex items-center justify-center space-x-1.5 transition active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>{settingsSaving ? 'Saving...' : 'Save & Broadcast'}</span>
            </button>
          </div>
        </div>

        {/* PLAYERS & TRANSACTIONS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* PLAYERS */}
          <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-3">
            <h2 className="text-xs sm:text-sm font-black text-gray-300 uppercase tracking-wider">Live Players</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[320px]">
                <thead className="bg-[#0E131F] text-gray-400">
                  <tr>
                    <th className="p-2">Player</th>
                    <th className="p-2">ID</th>
                    <th className="p-2">Balance</th>
                    <th className="p-2">Cards</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {players.map((p) => (
                    <tr key={p.id}>
                      <td className="p-2 font-bold text-white truncate max-w-[120px]">{p.username}</td>
                      <td className="p-2 font-mono text-gray-400">{p.id}</td>
                      <td className="p-2 text-emerald-400 font-mono font-bold">{p.balance} ETB</td>
                      <td className="p-2 font-bold">{p.cards || 0}</td>
                    </tr>
                  ))}
                  {players.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-4 text-center text-gray-500">No active players online</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* TRANSACTIONS */}
          <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-3">
            <h2 className="text-xs sm:text-sm font-black text-gray-300 uppercase tracking-wider">Pending Cashier Requests</h2>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {transactions.map((tx) => (
                <div key={tx.id} className="p-2.5 bg-[#0E131F] border border-[#1E293B] rounded-lg flex items-center justify-between text-xs">
                  <div>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                      {tx.type}
                    </span>
                    <span className="font-bold text-white ml-2">{tx.amount} ETB</span>
                    <p className="text-[11px] text-gray-400 mt-1">
                      User: <strong className="text-white">{tx.username}</strong> | Ref: <span className="font-mono text-amber-300">{tx.transactionRef || tx.accountDetails}</span>
                    </p>
                  </div>
                  <div className="flex space-x-1.5">
                    <button
                      onClick={() => handleTxAction(tx.id, 'approve')}
                      className="p-1.5 bg-emerald-500 hover:bg-emerald-600 text-black rounded"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleTxAction(tx.id, 'reject')}
                      className="p-1.5 bg-red-500 hover:bg-red-600 text-white rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {transactions.length === 0 && (
                <p className="text-center text-gray-500 py-6 text-xs">No pending transactions</p>
              )}
            </div>
          </div>
        </div>

        {/* PAYMENT METHODS */}
        <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-4">
          <h2 className="text-xs sm:text-sm font-black text-amber-400 uppercase tracking-wider">Cashier Deposit & Withdrawal Accounts</h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {paymentAccounts.map((acc) => (
              <div key={acc.id} className="p-3 bg-[#0E131F] border border-[#1E293B] rounded-lg flex justify-between items-start text-xs">
                <div>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${acc.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                    {acc.type}
                  </span>
                  <p className="font-bold text-white mt-1 text-sm">{acc.provider}</p>
                  <p className="font-mono text-emerald-400 font-bold">{acc.accountNumber}</p>
                  {acc.accountName && <p className="text-gray-400 text-[10px]">{acc.accountName}</p>}
                </div>
                <div className="flex space-x-1.5">
                  <button
                    onClick={() => setEditingAccount(acc)}
                    className="p-1.5 bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 rounded"
                    title="Edit account"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteAccount(acc.id)}
                    className="p-1.5 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded"
                    title="Delete account"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* ADD ACCOUNT */}
          <form onSubmit={handleCreateAccount} className="pt-3 border-t border-[#1E293B] grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end text-xs">
            <div>
              <label className="text-gray-400 block mb-1">Type</label>
              <select
                value={newAccount.type}
                onChange={(e) => setNewAccount({ ...newAccount, type: e.target.value })}
                className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"
              >
                <option value="DEPOSIT">Deposit Account</option>
                <option value="WITHDRAW">Withdraw Method</option>
              </select>
            </div>
            <div>
              <label className="text-gray-400 block mb-1">Provider</label>
              <input
                placeholder="Telebirr / CBE"
                value={newAccount.provider}
                onChange={(e) => setNewAccount({ ...newAccount, provider: e.target.value })}
                className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"
                required
              />
            </div>
            <div>
              <label className="text-gray-400 block mb-1">Account / Phone</label>
              <input
                placeholder="0911... or 1000..."
                value={newAccount.accountNumber}
                onChange={(e) => setNewAccount({ ...newAccount, accountNumber: e.target.value })}
                className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white font-mono"
                required
              />
            </div>
            <div>
              <label className="text-gray-400 block mb-1">Account Name</label>
              <input
                placeholder="Full Name"
                value={newAccount.accountName}
                onChange={(e) => setNewAccount({ ...newAccount, accountName: e.target.value })}
                className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"
              />
            </div>
            <button
              type="submit"
              className="p-2 bg-emerald-500 hover:bg-emerald-600 text-black font-bold rounded flex items-center justify-center space-x-1"
            >
              <Plus className="w-4 h-4" />
              <span>Add Account</span>
            </button>
          </form>
        </div>

        {/* EDIT MODAL */}
        {editingAccount && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-[#111726] border border-[#1E293B] p-5 rounded-xl max-w-md w-full space-y-3 text-xs">
              <div className="flex justify-between items-center border-b border-[#1E293B] pb-2.5">
                <h3 className="text-sm font-bold text-white">Edit Payment Method</h3>
                <button onClick={() => setEditingAccount(null)} className="text-gray-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleUpdateAccount} className="space-y-3">
                <div>
                  <label className="text-gray-400 block mb-1">Type</label>
                  <select
                    value={editingAccount.type}
                    onChange={(e) => setEditingAccount({ ...editingAccount, type: e.target.value })}
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"
                  >
                    <option value="DEPOSIT">Deposit Account</option>
                    <option value="WITHDRAW">Withdraw Method</option>
                  </select>
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Provider</label>
                  <input
                    value={editingAccount.provider}
                    onChange={(e) => setEditingAccount({ ...editingAccount, provider: e.target.value })}
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Account Number</label>
                  <input
                    value={editingAccount.accountNumber}
                    onChange={(e) => setEditingAccount({ ...editingAccount, accountNumber: e.target.value })}
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Account Name</label>
                  <input
                    value={editingAccount.accountName || ''}
                    onChange={(e) => setEditingAccount({ ...editingAccount, accountName: e.target.value })}
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"
                  />
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingAccount(null)}
                    className="px-3 py-2 bg-gray-700 text-white rounded font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-black rounded font-bold flex items-center space-x-1"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}