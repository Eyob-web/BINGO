import { useState, useEffect } from 'react';
import { Users, DollarSign, Clock, Settings, Plus, Trash2, Check, X, Edit2, ShieldAlert } from 'lucide-react';

const API_BASE = 'https://hagere-bingo-server.onrender.com';

export default function AdminApp() {
  const [activeTab, setActiveTab] = useState<'DASHBOARD' | 'CASHIER' | 'SETTINGS' | 'HISTORY'>('DASHBOARD');
  
  const [stats, setStats] = useState({ activePlayers: 0, totalPool: 0, remainingTime: 60, cardPrice: 10, totalUsers: 0, depToday: 0, withToday: 0, depAll: 0, withAll: 0, houseProfit: 0 });
  const [players, setPlayers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<any[]>([]);

  const [lobbyDuration, setLobbyDuration] = useState<string | number>('');
  const [stakePerCard, setStakePerCard] = useState<string | number>('');
  const [minCards, setMinCards] = useState<string | number>('');
  const [systemPercentage, setSystemPercentage] = useState<string | number>('');
  const [ballCalloutSpeed, setBallCalloutSpeed] = useState<string | number>('');
  
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accForm, setAccForm] = useState({ type: 'DEPOSIT', provider: '', accountNumber: '', accountName: '', instructions: '' });

  const loadConfigOnce = async () => {
    try {
      const d = await fetch(`${API_BASE}/api/admin/config`).then(r => r.json());
      setLobbyDuration(d.lobbyDuration || 60); setStakePerCard(d.cardPrice || 10); setMinCards(d.minCardsToStart || 2);
      setSystemPercentage(d.systemPercentage || 10); setBallCalloutSpeed((d.ballCalloutSpeed || 3000) / 1000);
    } catch (e) {}
  };

  const loadLiveStats = async () => {
    try {
      const [s, p, t, h, pay] = await Promise.all([
        fetch(`${API_BASE}/api/admin/stats`).then(r=>r.json()), fetch(`${API_BASE}/api/admin/players`).then(r=>r.json()),
        fetch(`${API_BASE}/api/admin/transactions/pending`).then(r=>r.json()), fetch(`${API_BASE}/api/admin/transactions/history`).then(r=>r.json()), fetch(`${API_BASE}/api/payment-methods`).then(r=>r.json())
      ]);
      setStats(s); setPlayers(p.players || []); setTransactions(t.transactions || []); setHistory(h.transactions || []); setPaymentAccounts(pay.accounts || []);
    } catch (e) {}
  };

  useEffect(() => { loadConfigOnce(); loadLiveStats(); const i = setInterval(loadLiveStats, 3000); return () => clearInterval(i); }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API_BASE}/api/admin/config`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lobbyDuration: Number(lobbyDuration), cardPrice: Number(stakePerCard), minCardsToStart: Number(minCards), systemPercentage: Number(systemPercentage), ballCalloutSpeed: Number(ballCalloutSpeed) * 1000 }) });
    alert('Settings Applied Successfully!');
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingAccId ? `${API_BASE}/api/admin/payment-methods/${editingAccId}` : `${API_BASE}/api/admin/payment-methods`;
    const method = editingAccId ? 'PUT' : 'POST';
    await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(accForm) });
    setAccForm({ type: 'DEPOSIT', provider: '', accountNumber: '', accountName: '', instructions: '' });
    setEditingAccId(null);
    loadLiveStats();
  };

  const handleEdit = (acc: any) => { setEditingAccId(acc.id); setAccForm(acc); setActiveTab('SETTINGS'); };
  const handleDelete = async (id: string) => { if (confirm('Delete?')) { await fetch(`${API_BASE}/api/admin/payment-methods/${id}`, { method: 'DELETE' }); loadLiveStats(); } };
  const handleTx = async (id: string, action: string) => { await fetch(`${API_BASE}/api/admin/transactions/${id}/${action}`, { method: 'POST' }); loadLiveStats(); };

  return (
    <div className="min-h-screen bg-[#0A0D14] text-white p-6 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        
        <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] flex flex-wrap gap-4 justify-between items-center">
          <div><h1 className="text-xl font-black text-amber-400">ADMIN CONTROL</h1></div>
          <div className="flex space-x-2 bg-[#0E131F] p-1 rounded-lg border border-[#222E44]">
            {['DASHBOARD', 'CASHIER', 'SETTINGS', 'HISTORY'].map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab as any)} className={`px-4 py-2 rounded text-xs font-bold transition-colors ${activeTab === tab ? 'bg-amber-500 text-black' : 'text-gray-400 hover:text-white'}`}>{tab}</button>
            ))}
          </div>
        </div>

        {activeTab === 'DASHBOARD' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-emerald-400"><Users className="w-4 h-4"/><span className="text-[10px] font-bold uppercase">Players</span></div><p className="text-xl font-black mt-2">{stats.activePlayers}</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-amber-400"><DollarSign className="w-4 h-4"/><span className="text-[10px] font-bold uppercase">Pot Pool</span></div><p className="text-xl font-black mt-2">{stats.totalPool} ETB</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-blue-400"><Clock className="w-4 h-4"/><span className="text-[10px] font-bold uppercase">Timer</span></div><p className="text-xl font-black mt-2">{stats.remainingTime}s</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-purple-400"><Users className="w-4 h-4"/><span className="text-[10px] font-bold uppercase">Total Accounts</span></div><p className="text-xl font-black mt-2">{stats.totalUsers}</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-amber-500/30"><div className="flex items-center space-x-2 text-amber-500"><ShieldAlert className="w-4 h-4"/><span className="text-[10px] font-bold uppercase">House Profit</span></div><p className="text-xl font-black mt-2 text-amber-500">{stats.houseProfit.toFixed(2)} ETB</p></div>
            </div>
            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
              <h2 className="text-sm font-black text-gray-300 uppercase mb-3">Live Players</h2>
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0E131F] text-gray-400"><tr><th className="p-2">Name</th><th className="p-2">Balance</th><th className="p-2">Cards</th></tr></thead>
                <tbody className="divide-y divide-[#1E293B]">{players.map(p => <tr key={p.id}><td className="p-2 font-bold">{p.username}</td><td className="p-2 text-emerald-400">{p.balance} ETB</td><td className="p-2 text-amber-400">{p.cards}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'CASHIER' && (
          <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
            <h2 className="text-sm font-black text-amber-400 uppercase mb-4">Pending Requests</h2>
            <div className="space-y-2">
              {transactions.map(tx => (
                <div key={tx.id} className="p-3 bg-[#0E131F] border border-[#1E293B] rounded-lg flex items-center justify-between text-xs">
                  <div>
                    <span className={`px-2 py-1 rounded font-bold ${tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>{tx.type}</span>
                    <span className="font-bold text-white ml-2 text-sm">{tx.amount} ETB</span>
                    <p className="text-gray-400 mt-1">User: <strong className="text-white">{tx.username}</strong> | Ref: {tx.transactionRef || tx.accountDetails}</p>
                  </div>
                  <div className="flex space-x-2">
                    <button onClick={() => handleTx(tx.id, 'approve')} className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-black font-bold rounded">Approve</button>
                    <button onClick={() => handleTx(tx.id, 'reject')} className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white font-bold rounded">Reject</button>
                  </div>
                </div>
              ))}
              {transactions.length === 0 && <p className="text-gray-500">No pending transactions.</p>}
            </div>
          </div>
        )}

        {activeTab === 'SETTINGS' && (
          <div className="space-y-6">
            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
              <h2 className="text-sm font-black text-amber-400 uppercase mb-4">Game Variables</h2>
              <form onSubmit={handleSaveSettings} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
                <div><label className="text-xs text-gray-400 mb-1 block">Lobby (Secs)</label><input type="number" value={lobbyDuration} onChange={e=>setLobbyDuration(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" /></div>
                <div><label className="text-xs text-gray-400 mb-1 block">Card Price (ETB)</label><input type="number" value={stakePerCard} onChange={e=>setStakePerCard(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" /></div>
                <div><label className="text-xs text-gray-400 mb-1 block">Min Cards</label><input type="number" value={minCards} onChange={e=>setMinCards(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" /></div>
                <div><label className="text-xs text-gray-400 mb-1 block">System Takeover (%)</label><input type="number" value={systemPercentage} onChange={e=>setSystemPercentage(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" /></div>
                <div><label className="text-xs text-gray-400 mb-1 block">Ball Speed (Secs)</label><input type="number" step="0.5" value={ballCalloutSpeed} onChange={e=>setBallCalloutSpeed(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white" /></div>
                <button type="submit" className="p-2 bg-amber-500 text-black font-bold rounded col-span-full">Save Rules</button>
              </form>
            </div>

            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
              <h2 className="text-sm font-black text-emerald-400 uppercase mb-4">{editingAccId ? 'Edit' : 'Add'} Payment Method</h2>
              <form onSubmit={handleSaveAccount} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs mb-6">
                <div><label className="text-gray-400">Type</label><select value={accForm.type} onChange={e=>setAccForm({...accForm, type: e.target.value})} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 text-white"><option value="DEPOSIT">Deposit</option><option value="WITHDRAW">Withdraw</option></select></div>
                <div><label className="text-gray-400">Provider</label><input value={accForm.provider} onChange={e=>setAccForm({...accForm, provider: e.target.value})} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2" required /></div>
                <div><label className="text-gray-400">Account No</label><input value={accForm.accountNumber} onChange={e=>setAccForm({...accForm, accountNumber: e.target.value})} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2 font-mono" required /></div>
                <div><label className="text-gray-400">Name</label><input value={accForm.accountName} onChange={e=>setAccForm({...accForm, accountName: e.target.value})} className="w-full bg-[#0E131F] border border-[#222E44] rounded p-2" required /></div>
                <div className="flex space-x-2">
                  <button type="submit" className="p-2 bg-emerald-500 text-black font-bold rounded flex-1">{editingAccId ? 'Update' : 'Add'}</button>
                  {editingAccId && <button type="button" onClick={() => {setEditingAccId(null); setAccForm({type:'DEPOSIT',provider:'',accountNumber:'',accountName:'',instructions:''})}} className="p-2 bg-gray-600 rounded">Cancel</button>}
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {paymentAccounts.map(acc => (
                  <div key={acc.id} className="p-3 bg-[#0E131F] border border-[#1E293B] rounded-lg flex justify-between items-start text-xs">
                    <div>
                      <span className={`px-1.5 py-0.5 rounded font-bold ${acc.type === 'DEPOSIT' ? 'text-emerald-400 bg-emerald-400/10' : 'text-amber-400 bg-amber-400/10'}`}>{acc.type}</span>
                      <p className="font-bold text-white mt-2">{acc.provider} - <span className="font-mono text-emerald-400">{acc.accountNumber}</span></p>
                      <p className="text-gray-400">{acc.accountName}</p>
                    </div>
                    <div className="flex space-x-1">
                      <button onClick={() => handleEdit(acc)} className="p-1.5 bg-blue-500/20 text-blue-400 rounded"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(acc.id)} className="p-1.5 bg-red-500/20 text-red-400 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'HISTORY' && (
           <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
             <h2 className="text-sm font-black text-gray-300 uppercase mb-4">Past Transactions</h2>
             <table className="w-full text-xs text-left">
               <thead className="bg-[#0E131F] text-gray-400"><tr><th className="p-2">Date</th><th className="p-2">Type</th><th className="p-2">Player</th><th className="p-2">Amount</th></tr></thead>
               <tbody className="divide-y divide-[#1E293B]">
                 {history.map(tx => <tr key={tx.id}><td className="p-2 text-gray-400">{new Date(tx.createdAt).toLocaleDateString()}</td><td className={`p-2 font-bold ${tx.type==='DEPOSIT'?'text-emerald-400':'text-amber-400'}`}>{tx.type}</td><td className="p-2 text-white">{tx.username}</td><td className="p-2 text-white font-mono">{tx.amount}</td></tr>)}
               </tbody>
             </table>
           </div>
        )}
      </div>
    </div>
  );
}