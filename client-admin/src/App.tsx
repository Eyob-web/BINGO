import { useState, useEffect } from 'react';
import { Users, DollarSign, Clock, Settings, Plus, Trash2, Check, X, Edit2, ShieldAlert, Lock, TrendingUp, TrendingDown, Wallet } from 'lucide-react';

const API_BASE = 'https://hagere-bingo-server.onrender.com';

export default function AdminApp() {
  // --- SECURITY WALL STATE ---
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);

  const [activeTab, setActiveTab] = useState<'DASHBOARD' | 'CASHIER' | 'SETTINGS' | 'HISTORY'>('DASHBOARD');
  
  const [stats, setStats] = useState({ activePlayers: 0, totalPool: 0, remainingTime: 60, cardPrice: 10, totalUsers: 0, depToday: 0, withToday: 0, depAll: 0, withAll: 0, houseProfit: 0 });
  const [players, setPlayers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<any[]>([]);

  // GAME VARIABLES
  const [lobbyDuration, setLobbyDuration] = useState<string | number>('');
  const [stakePerCard, setStakePerCard] = useState<string | number>('');
  const [minCards, setMinCards] = useState<string | number>('');
  const [systemPercentage, setSystemPercentage] = useState<string | number>('');
  const [ballCalloutSpeed, setBallCalloutSpeed] = useState<string | number>('');
  
  // NEW: WAGERING VARIABLES
  const [referralBonus, setReferralBonus] = useState<string | number>('');
  const [wageringMultiplier, setWageringMultiplier] = useState<string | number>('');
  
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accForm, setAccForm] = useState({ type: 'DEPOSIT', provider: '', accountNumber: '', accountName: '', instructions: '' });

  // LOGIN HANDLER
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'EyobAdmin') { // <-- CHANGE YOUR ADMIN PASSWORD HERE
      setIsAuthenticated(true);
      setLoginError(false);
    } else {
      setLoginError(true);
      setPasswordInput('');
    }
  };

  const loadConfigOnce = async () => {
    try {
      const d = await fetch(`${API_BASE}/api/admin/config`).then(r => r.json());
      setLobbyDuration(d.lobbyDuration || 60); setStakePerCard(d.cardPrice || 10); setMinCards(d.minPlayersToStart || 2);
      setSystemPercentage(d.systemPercentage || 10); setBallCalloutSpeed((d.ballCalloutSpeed || 3000) / 1000);
      setReferralBonus(d.referralBonusAmount || 20); setWageringMultiplier(d.wageringMultiplier || 3);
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

  useEffect(() => { 
    if (isAuthenticated) {
      loadConfigOnce(); 
      loadLiveStats(); 
      const i = setInterval(loadLiveStats, 3000); 
      return () => clearInterval(i); 
    }
  }, [isAuthenticated]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API_BASE}/api/admin/config`, { 
      method: 'POST', 
      headers: { 'Content-Type': 'application/json' }, 
      body: JSON.stringify({ 
        lobbyDuration: Number(lobbyDuration), 
        cardPrice: Number(stakePerCard), 
        minPlayersToStart: Number(minCards), 
        systemPercentage: Number(systemPercentage), 
        ballCalloutSpeed: Number(ballCalloutSpeed) * 1000,
        referralBonusAmount: Number(referralBonus),
        wageringMultiplier: Number(wageringMultiplier)
      }) 
    });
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

  // --- RENDER SECURITY WALL ---
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#0A0D14] flex items-center justify-center p-6 font-sans">
        <div className="w-full max-w-sm bg-[#111726] border border-[#1E293B] rounded-2xl p-8 shadow-2xl text-center">
          <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <Lock className="w-8 h-8 text-amber-500" />
          </div>
          <h1 className="text-2xl font-black text-white mb-2 tracking-wider">SECURE LOGIN</h1>
          <p className="text-xs text-gray-500 mb-8 uppercase tracking-widest">Admin Authorization Required</p>
          
          <form onSubmit={handleLogin} className="space-y-4">
            <input 
              type="password" 
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Enter Master Password" 
              className={`w-full bg-[#0E131F] border rounded-xl p-4 text-center text-white tracking-widest focus:outline-none transition-colors ${loginError ? 'border-red-500 focus:border-red-500' : 'border-[#222E44] focus:border-amber-500'}`}
            />
            {loginError && <p className="text-red-500 text-xs font-bold">Incorrect Password. Access Denied.</p>}
            <button type="submit" className="w-full py-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-wider transition-transform active:scale-95 shadow-lg shadow-amber-500/20">
              Authenticate
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- RENDER ADMIN DASHBOARD ---
  return (
    <div className="min-h-screen bg-[#0A0D14] text-white p-6 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        
        <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] flex flex-wrap gap-4 justify-between items-center shadow-lg">
          <div><h1 className="text-xl font-black text-amber-400 tracking-wider">GOJJO BINGO COMMAND</h1></div>
          <div className="flex space-x-2 bg-[#0E131F] p-1 rounded-lg border border-[#222E44]">
            {['DASHBOARD', 'CASHIER', 'SETTINGS', 'HISTORY'].map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab as any)} className={`px-4 py-2 rounded text-xs font-bold transition-all ${activeTab === tab ? 'bg-amber-500 text-black shadow-md' : 'text-gray-400 hover:text-white'}`}>{tab}</button>
            ))}
          </div>
        </div>

        {activeTab === 'DASHBOARD' && (
          <div className="space-y-6">
            
            {/* THE BIG THREE FINANCIAL TRACKERS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gradient-to-br from-[#111726] to-[#0A0D14] p-5 rounded-xl border border-emerald-500/30 shadow-lg">
                <div className="flex items-center space-x-3 text-emerald-400 mb-2">
                  <div className="p-2 bg-emerald-500/20 rounded-lg"><TrendingUp className="w-5 h-5"/></div>
                  <span className="text-xs font-black uppercase tracking-widest">Total Deposits</span>
                </div>
                <p className="text-3xl font-black mt-2 text-white">{stats.depAll.toFixed(2)} <span className="text-sm text-gray-500">ETB</span></p>
                <p className="text-xs text-emerald-500 mt-2 font-bold">+ {stats.depToday.toFixed(2)} ETB Today</p>
              </div>

              <div className="bg-gradient-to-br from-[#111726] to-[#0A0D14] p-5 rounded-xl border border-red-500/30 shadow-lg">
                <div className="flex items-center space-x-3 text-red-400 mb-2">
                  <div className="p-2 bg-red-500/20 rounded-lg"><TrendingDown className="w-5 h-5"/></div>
                  <span className="text-xs font-black uppercase tracking-widest">Total Withdrawals</span>
                </div>
                <p className="text-3xl font-black mt-2 text-white">{stats.withAll.toFixed(2)} <span className="text-sm text-gray-500">ETB</span></p>
                <p className="text-xs text-red-500 mt-2 font-bold">- {stats.withToday.toFixed(2)} ETB Today</p>
              </div>

              <div className="bg-gradient-to-br from-amber-500/20 to-[#111726] p-5 rounded-xl border border-amber-500 shadow-lg shadow-amber-500/10">
                <div className="flex items-center space-x-3 text-amber-500 mb-2">
                  <div className="p-2 bg-amber-500/20 rounded-lg"><ShieldAlert className="w-5 h-5"/></div>
                  <span className="text-xs font-black uppercase tracking-widest">Net House Profit</span>
                </div>
                <p className="text-3xl font-black mt-2 text-amber-400">{stats.houseProfit.toFixed(2)} <span className="text-sm text-amber-500/50">ETB</span></p>
                <p className="text-xs text-amber-500 mt-2 font-bold">100% Risk Free Revenue</p>
              </div>
            </div>

            {/* LIVE GAME STATS */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-emerald-400"><Users className="w-4 h-4"/><span className="text-[10px] font-bold uppercase tracking-wider">Active Players</span></div><p className="text-xl font-black mt-2">{stats.activePlayers}</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-amber-400"><DollarSign className="w-4 h-4"/><span className="text-[10px] font-bold uppercase tracking-wider">Current Pot</span></div><p className="text-xl font-black mt-2">{stats.totalPool} ETB</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-blue-400"><Clock className="w-4 h-4"/><span className="text-[10px] font-bold uppercase tracking-wider">Room Timer</span></div><p className="text-xl font-black mt-2">{stats.remainingTime}s</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-purple-400"><Wallet className="w-4 h-4"/><span className="text-[10px] font-bold uppercase tracking-wider">Registered Users</span></div><p className="text-xl font-black mt-2">{stats.totalUsers}</p></div>
            </div>

            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
              <h2 className="text-sm font-black text-gray-300 uppercase tracking-widest mb-3">Live Player Balances</h2>
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0E131F] text-gray-400"><tr><th className="p-3 rounded-tl-lg">Name</th><th className="p-3">Cash Balance</th><th className="p-3 rounded-tr-lg">Active Cards</th></tr></thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {players.map(p => <tr key={p.id} className="hover:bg-[#0E131F] transition-colors"><td className="p-3 font-bold">{p.username}</td><td className="p-3 text-emerald-400 font-mono">{p.balance} ETB</td><td className="p-3 text-amber-400 font-mono">{p.cards}</td></tr>)}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'CASHIER' && (
          <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
            <h2 className="text-sm font-black text-amber-400 uppercase tracking-widest mb-4">Pending Financial Requests</h2>
            <div className="space-y-3">
              {transactions.map(tx => (
                <div key={tx.id} className="p-4 bg-[#0E131F] border border-[#1E293B] rounded-xl flex items-center justify-between text-xs transition-colors hover:border-gray-600">
                  <div>
                    <span className={`px-2.5 py-1 rounded-md font-bold uppercase tracking-wider ${tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>{tx.type}</span>
                    <span className="font-black text-white ml-3 text-lg font-mono">{tx.amount} ETB</span>
                    <div className="text-gray-400 mt-2 space-y-0.5">
                      <p>Player: <strong className="text-white">@{tx.username}</strong></p>
                      <p>Ref / Account: <span className="text-amber-400 font-mono">{tx.transactionRef || tx.accountDetails}</span></p>
                    </div>
                  </div>
                  <div className="flex flex-col space-y-2">
                    <button onClick={() => handleTx(tx.id, 'approve')} className="px-6 py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-black rounded-lg transition-transform active:scale-95 shadow-lg shadow-emerald-500/20">APPROVE</button>
                    <button onClick={() => handleTx(tx.id, 'reject')} className="px-6 py-2 bg-[#1E293B] hover:bg-red-500 hover:text-white text-gray-400 font-bold rounded-lg transition-transform active:scale-95">REJECT</button>
                  </div>
                </div>
              ))}
              {transactions.length === 0 && (
                <div className="text-center py-10 text-gray-500 font-bold tracking-widest uppercase">
                  <Check className="w-10 h-10 mx-auto mb-2 opacity-50" />
                  No Pending Requests.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'SETTINGS' && (
          <div className="space-y-6">
            
            {/* WAGERING & GAME RULES SETTINGS */}
            <div className="bg-[#111726] p-5 rounded-xl border border-[#1E293B] shadow-lg">
              <h2 className="text-sm font-black text-amber-400 uppercase tracking-widest mb-5 border-b border-[#1E293B] pb-3">Casino Engine & Wagering Rules</h2>
              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Referral Engine Controls */}
                  <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl space-y-4">
                    <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-2 flex items-center"><Users className="w-4 h-4 mr-2"/> Referral Engine</h3>
                    <div><label className="text-xs text-gray-400 mb-1 block">Referral Bonus (ETB)</label><input type="number" value={referralBonus} onChange={e=>setReferralBonus(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">Wagering Multiplier (x)</label>
                      <input type="number" value={wageringMultiplier} onChange={e=>setWageringMultiplier(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                      <p className="text-[10px] text-gray-500 mt-1">If Bonus is {referralBonus} and Multiplier is {wageringMultiplier}, player must wager {Number(referralBonus)*Number(wageringMultiplier) || 0} ETB to unlock cash.</p>
                    </div>
                  </div>

                  {/* Core Game Mechanics */}
                  <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-xl space-y-4">
                    <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2 flex items-center"><Settings className="w-4 h-4 mr-2"/> Game Mechanics</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div><label className="text-xs text-gray-400 mb-1 block">Card Price (ETB)</label><input type="number" value={stakePerCard} onChange={e=>setStakePerCard(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">House Edge (%)</label><input type="number" value={systemPercentage} onChange={e=>setSystemPercentage(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">Lobby Timer (s)</label><input type="number" value={lobbyDuration} onChange={e=>setLobbyDuration(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">Ball Speed (s)</label><input type="number" step="0.5" value={ballCalloutSpeed} onChange={e=>setBallCalloutSpeed(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div className="col-span-2"><label className="text-xs text-gray-400 mb-1 block">Min Players To Start</label><input type="number" value={minCards} onChange={e=>setMinCards(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                    </div>
                  </div>
                </div>
                <button type="submit" className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-widest rounded-xl transition-transform active:scale-95 shadow-lg shadow-amber-500/20">
                  Save All Casino Rules
                </button>
              </form>
            </div>

            {/* PAYMENT METHODS */}
            <div className="bg-[#111726] p-5 rounded-xl border border-[#1E293B]">
              <h2 className="text-sm font-black text-blue-400 uppercase tracking-widest mb-4">{editingAccId ? 'Edit' : 'Add'} Payment Gateway</h2>
              <form onSubmit={handleSaveAccount} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs mb-8 p-4 bg-[#0E131F] rounded-xl border border-[#1E293B]">
                <div>
                  <label className="text-gray-400 font-bold mb-1 block">Direction</label>
                  <select value={accForm.type} onChange={e=>setAccForm({...accForm, type: e.target.value})} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 text-white">
                    <option value="DEPOSIT">Deposit</option>
                    <option value="WITHDRAW">Withdraw</option>
                  </select>
                </div>
                <div>
                  <label className="text-gray-400 font-bold mb-1 block">Provider (e.g. Telebirr)</label>
                  <input value={accForm.provider} onChange={e=>setAccForm({...accForm, provider: e.target.value})} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 text-white" required />
                </div>
                
                {/* 🚨 Conditionally render the account fields 🚨 */}
                {accForm.type === 'DEPOSIT' ? (
                  <>
                    <div>
                      <label className="text-gray-400 font-bold mb-1 block">Account Number</label>
                      <input value={accForm.accountNumber} onChange={e=>setAccForm({...accForm, accountNumber: e.target.value})} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 font-mono text-white" required />
                    </div>
                    <div>
                      <label className="text-gray-400 font-bold mb-1 block">Holder Name</label>
                      <input value={accForm.accountName} onChange={e=>setAccForm({...accForm, accountName: e.target.value})} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 text-white" required />
                    </div>
                  </>
                ) : (
                  <div className="md:col-span-2 flex items-center h-full pb-3">
                    <span className="text-gray-500 text-[10px] uppercase font-bold tracking-wider">
                      ✅ No admin details needed for withdrawals
                    </span>
                  </div>
                )}

                <div className="flex space-x-2">
                  <button type="submit" className="py-2.5 px-4 bg-blue-500 hover:bg-blue-400 text-white font-bold rounded-lg flex-1 transition-transform active:scale-95">{editingAccId ? 'Update' : 'Add Method'}</button>
                  {editingAccId && <button type="button" onClick={() => {setEditingAccId(null); setAccForm({type:'DEPOSIT',provider:'',accountNumber:'',accountName:'',instructions:''})}} className="p-2.5 bg-gray-600 rounded-lg text-white"><X className="w-4 h-4"/></button>}
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {paymentAccounts.map(acc => (
                  <div key={acc.id} className="p-4 bg-[#0E131F] border border-[#1E293B] rounded-xl flex justify-between items-center text-sm shadow-md">
                    <div>
                      <span className={`px-2 py-1 text-[10px] uppercase tracking-wider rounded font-black ${acc.type === 'DEPOSIT' ? 'text-emerald-400 bg-emerald-400/10' : 'text-amber-400 bg-amber-400/10'}`}>{acc.type}</span>
                      <p className="font-bold text-white mt-3">
                        {acc.provider} 
                        {/* Only show the account number dot and text if it's a deposit */}
                        {acc.type === 'DEPOSIT' && (
                          <>
                            <span className="text-gray-500 mx-1">•</span> 
                            <span className="font-mono text-blue-400">{acc.accountNumber}</span>
                          </>
                        )}
                      </p>
                      {/* Show the holder name for deposits, or a helper text for withdrawals */}
                      {acc.type === 'DEPOSIT' ? (
                        <p className="text-gray-400 text-xs mt-1">{acc.accountName}</p>
                      ) : (
                        <p className="text-gray-600 text-[10px] mt-1 italic">Players provide their own details</p>
                      )}
                    </div>
                    <div className="flex flex-col space-y-2">
                      <button onClick={() => handleEdit(acc)} className="p-2 bg-[#111726] hover:bg-blue-500/20 text-gray-400 hover:text-blue-400 border border-[#1E293B] rounded-lg transition-colors"><Edit2 className="w-4 h-4" /></button>
                      <button onClick={() => handleDelete(acc.id)} className="p-2 bg-[#111726] hover:bg-red-500/20 text-gray-400 hover:text-red-400 border border-[#1E293B] rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'HISTORY' && (
           <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
             <h2 className="text-sm font-black text-gray-300 uppercase tracking-widest mb-4">Immutable Ledger</h2>
             <table className="w-full text-xs text-left">
               <thead className="bg-[#0E131F] text-gray-400"><tr><th className="p-3 rounded-tl-lg">Date</th><th className="p-3">Type</th><th className="p-3">Player</th><th className="p-3 rounded-tr-lg">Amount</th></tr></thead>
               <tbody className="divide-y divide-[#1E293B]">
                 {history.map(tx => (
                   <tr key={tx.id} className="hover:bg-[#0E131F] transition-colors">
                     <td className="p-3 text-gray-500">{new Date(tx.createdAt).toLocaleString()}</td>
                     <td className={`p-3 font-bold uppercase tracking-wider ${tx.type==='DEPOSIT'?'text-emerald-400':'text-red-400'}`}>{tx.type}</td>
                     <td className="p-3 text-white font-bold">@{tx.username}</td>
                     <td className="p-3 text-white font-mono text-sm">{tx.amount} ETB</td>
                   </tr>
                 ))}
               </tbody>
             </table>
           </div>
        )}
      </div>
    </div>
  );
}