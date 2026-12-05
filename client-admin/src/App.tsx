import { useState, useEffect, useMemo } from 'react';
import {
  Users, DollarSign, Clock, Settings, Trash2, Check, X, Edit2,
  ShieldAlert, Lock, TrendingUp, TrendingDown, Wallet, Calendar,
  Search, Bell, Eye, Gift, Zap, Bot
} from 'lucide-react';

// Automatically switch between local backend and live Railway backend
const API_BASE =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:4000'
    : 'https://sincere-analysis-production-72a665dc.up.railway.app';

const getTodayDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const toLocalDateKey = (isoString: string) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function AdminApp() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);

  const [activeTab, setActiveTab] = useState<'DASHBOARD' | 'USERS' | 'CASHIER' | 'HISTORY' | 'SETTINGS'>('DASHBOARD');

  const [stats, setStats] = useState<any>({
    activePlayers: 0,
    activeBotsCount: 0,
    botCount: 0,
    botWinInterval: 10,
    totalPool: 0,
    remainingTime: 60,
    cardPrice: 10,
    totalUsers: 0,
    depToday: 0,
    withToday: 0,
    depAll: 0,
    withAll: 0,
    houseProfit: 0,
    houseProfitToday: 0,
    dailyHouseProfitMap: {},
    systemWinEnabled: false,
    gamesPlayedCount: 0,
    isSystemWinRound: false
  });

  const [players, setPlayers] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<any[]>([]);

  const [dashboardDate, setDashboardDate] = useState<string>(getTodayDateString());
  const [historyDate, setHistoryDate] = useState<string>(getTodayDateString());
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'ALL' | 'DEPOSIT' | 'WITHDRAW'>('ALL');

  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'ALL' | 'ONLINE' | 'HAS_BALANCE' | 'HAS_BONUS'>('ALL');
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editMainBal, setEditMainBal] = useState<string>('');
  const [editBonusBal, setEditBonusBal] = useState<string>('');
  const [manualUserId, setManualUserId] = useState('');
  const [manualMainBal, setManualMainBal] = useState('');
  const [manualBonusBal, setManualBonusBal] = useState('');
  const [bulkBonusAmount, setBulkBonusAmount] = useState('');

  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // GAME, BOT ENGINE, CASHIER LIMITS & BONUS PROMOTION VARIABLES
  const [lobbyDuration, setLobbyDuration] = useState<string | number>(60);
  const [stakePerCard, setStakePerCard] = useState<string | number>(10);
  const [minCards, setMinCards] = useState<string | number>(2);
  const [systemPercentage, setSystemPercentage] = useState<string | number>(10);
  const [ballCalloutSpeed, setBallCalloutSpeed] = useState<string | number>(3);
  const [referralBonus, setReferralBonus] = useState<string | number>(20);
  const [wageringMultiplier, setWageringMultiplier] = useState<string | number>(3);
  const [minDeposit, setMinDeposit] = useState<string | number>(50);
  const [minWithdrawal, setMinWithdrawal] = useState<string | number>(100);
  const [welcomeBonusAmount, setWelcomeBonusAmount] = useState<string | number>(0);
  const [firstDepositBonusPercent, setFirstDepositBonusPercent] = useState<string | number>(0);
  const [happyHourEnabled, setHappyHourEnabled] = useState<boolean>(false);
  const [happyHourBonusPercent, setHappyHourBonusPercent] = useState<string | number>(0);
  const [botCount, setBotCount] = useState<string | number>(0);
  const [botWinInterval, setBotWinInterval] = useState<string | number>(10);

  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accForm, setAccForm] = useState({ type: 'DEPOSIT', provider: '', accountNumber: '', accountName: '', instructions: '' });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'EyobAdmin') {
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
      setLobbyDuration(d.lobbyDuration || 60);
      setStakePerCard(d.cardPrice || 10);
      setMinCards(d.minCardsToStart || d.minPlayersToStart || 2);
      setSystemPercentage(d.systemPercentage || 10);
      setBallCalloutSpeed((d.ballCalloutSpeed || 3000) / 1000);
      setReferralBonus(d.referralBonusAmount || 20);
      setWageringMultiplier(d.wageringMultiplier || 3);
      setMinDeposit(d.minDeposit ?? 50);
      setMinWithdrawal(d.minWithdrawal ?? 100);
      setWelcomeBonusAmount(d.welcomeBonusAmount ?? 0);
      setFirstDepositBonusPercent(d.firstDepositBonusPercent ?? 0);
      setHappyHourEnabled(Boolean(d.happyHourEnabled));
      setHappyHourBonusPercent(d.happyHourBonusPercent ?? 0);
      setBotCount(d.botCount ?? 0);
      setBotWinInterval(d.botWinInterval ?? 10);
    } catch (e) {}
  };

  const loadLiveStats = async () => {
    try {
      const [s, p, u, t, h, pay] = await Promise.all([
        fetch(`${API_BASE}/api/admin/stats`).then(r => r.json()),
        fetch(`${API_BASE}/api/admin/players`).then(r => r.json()),
        fetch(`${API_BASE}/api/admin/users`).then(r => r.json()).catch(() => ({ users: [] })),
        fetch(`${API_BASE}/api/admin/transactions/pending`).then(r => r.json()),
        fetch(`${API_BASE}/api/admin/transactions/history`).then(r => r.json()),
        fetch(`${API_BASE}/api/payment-methods`).then(r => r.json())
      ]);
      setStats((prev: any) => ({ ...prev, ...s }));
      setPlayers(p.players || []);
      setAllUsers(u.users || []);
      setTransactions(t.transactions || []);
      setHistory((h.transactions || []).filter((tx: any) => tx.status === 'APPROVED'));
      setPaymentAccounts(pay.accounts || []);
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

  const dashboardDayMetrics = useMemo(() => {
    const todayStr = getTodayDateString();
    const isToday = dashboardDate === todayStr;

    const approvedOnDate = history.filter(
      tx => tx.status === 'APPROVED' && toLocalDateKey(tx.createdAt) === dashboardDate
    );

    const depOnDate = approvedOnDate
      .filter(tx => tx.type === 'DEPOSIT')
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

    const withOnDate = approvedOnDate
      .filter(tx => tx.type === 'WITHDRAW')
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

    const recordedDailyProfit = stats.dailyHouseProfitMap?.[dashboardDate];
    const profitOnDate =
      recordedDailyProfit !== undefined
        ? Number(recordedDailyProfit)
        : isToday
        ? Number(stats.houseProfitToday || stats.houseProfit || 0)
        : Math.max(0, depOnDate - withOnDate);

    return {
      deposits: isToday && depOnDate === 0 ? Number(stats.depToday || 0) : depOnDate,
      withdrawals: isToday && withOnDate === 0 ? Number(stats.withToday || 0) : withOnDate,
      houseProfit: profitOnDate,
      txCount: approvedOnDate.length
    };
  }, [dashboardDate, history, stats]);

  const filteredHistory = useMemo(() => {
    return history
      .filter(tx => {
        if (tx.status !== 'APPROVED') return false;
        const matchesDate = !historyDate || toLocalDateKey(tx.createdAt) === historyDate;
        const matchesType = historyTypeFilter === 'ALL' || tx.type === historyTypeFilter;
        return matchesDate && matchesType;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [history, historyDate, historyTypeFilter]);

  const filteredUsers = useMemo(() => {
    const map = new Map<string, any>();
    allUsers.forEach(u => map.set(String(u.id), u));
    players.forEach(p => {
      const existing = map.get(String(p.id)) || {};
      map.set(String(p.id), {
        ...existing,
        id: String(p.id),
        username: p.username || existing.username || 'Player',
        phoneNumber: p.phoneNumber || existing.phoneNumber || '',
        balance: Number(p.balance ?? existing.balance ?? 0),
        bonusBalance: Number(p.bonusBalance ?? existing.bonusBalance ?? 0),
        cards: Number(p.cards ?? existing.cards ?? 0),
        isOnline: true
      });
    });

    const list = Array.from(map.values());
    return list
      .filter(u => {
        const q = userSearch.trim().toLowerCase();
        const matchesQuery =
          !q ||
          String(u.username || '').toLowerCase().includes(q) ||
          String(u.id || '').toLowerCase().includes(q) ||
          String(u.phoneNumber || '').toLowerCase().includes(q);

        if (!matchesQuery) return false;
        if (userFilter === 'ONLINE') return Boolean(u.isOnline);
        if (userFilter === 'HAS_BALANCE') return Number(u.balance || 0) > 0;
        if (userFilter === 'HAS_BONUS') return Number(u.bonusBalance || 0) > 0;
        return true;
      })
      .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));
  }, [allUsers, players, userSearch, userFilter]);

  const pendingDepositsCount = transactions.filter(t => t.type === 'DEPOSIT').length;
  const pendingWithdrawsCount = transactions.filter(t => t.type === 'WITHDRAW').length;
  const totalPendingCount = transactions.length;

  const handleToggleSystemWin = async () => {
    try {
      const nextState = !stats.systemWinEnabled;
      const res = await fetch(`${API_BASE}/api/admin/system-win`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextState })
      }).then(r => r.json());

      if (res.success) {
        setStats((prev: any) => ({
          ...prev,
          systemWinEnabled: res.systemWinEnabled,
          gamesPlayedCount: res.gamesPlayedCount ?? prev.gamesPlayedCount,
          isSystemWinRound: res.isSystemWinRound ?? res.systemWinEnabled
        }));
      }
    } catch (e) {}
  };

  const handleSaveBotSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeBotCount = Math.min(10, Math.max(0, Math.floor(Number(botCount) || 0)));
    const safeInterval = Math.max(0, Math.floor(Number(botWinInterval) || 0));
    setBotCount(safeBotCount);
    setBotWinInterval(safeInterval);

    try {
      const res = await fetch(`${API_BASE}/api/admin/bot-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botCount: safeBotCount,
          botWinInterval: safeInterval
        })
      }).then(r => r.json());

      if (res.success) {
        setStats((prev: any) => ({
          ...prev,
          botCount: res.botCount,
          activeBotsCount: res.activeBotsCount,
          botWinInterval: res.botWinInterval,
          isSystemWinRound: res.isSystemWinRound
        }));
        loadLiveStats();
        alert(`Bot settings saved: ${safeBotCount} bot(s), win every ${safeInterval > 0 ? safeInterval + ' match(es)' : 'manual toggle only'}.`);
      }
    } catch (e) {}
  };

  const handleUpdateUserBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    await fetch(`${API_BASE}/api/admin/users/balance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: editingUser.id,
        username: editingUser.username,
        mainBalance: Number(editMainBal),
        bonusBalance: Number(editBonusBal)
      })
    });
    setEditingUser(null);
    loadLiveStats();
  };

  const handleDirectBalanceUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUserId.trim()) return;
    await fetch(`${API_BASE}/api/admin/users/balance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: manualUserId.trim(),
        mainBalance: manualMainBal !== '' ? Number(manualMainBal) : undefined,
        bonusBalance: manualBonusBal !== '' ? Number(manualBonusBal) : undefined
      })
    });
    setManualUserId('');
    setManualMainBal('');
    setManualBonusBal('');
    loadLiveStats();
    alert('User balance updated!');
  };

  const handleBulkBonusAll = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(bulkBonusAmount);
    if (!amt || amt <= 0) return;
    if (!confirm(`Credit +${amt} ETB Bonus to ALL registered users right now?`)) return;
    const res = await fetch(`${API_BASE}/api/admin/users/bonus-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amt })
    }).then(r => r.json());
    setBulkBonusAmount('');
    loadLiveStats();
    alert(`Credited +${amt} ETB Bonus to ${res.count || 0} registered user(s)!`);
  };

  const handleDeleteUser = async (user: any) => {
    if (!confirm(`Permanently delete user ${user.username} (ID: ${user.id}) and all their balances/records?`)) return;
    await fetch(`${API_BASE}/api/admin/users/${user.id}`, { method: 'DELETE' });
    loadLiveStats();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeBotCount = Math.min(10, Math.max(0, Math.floor(Number(botCount) || 0)));
    const safeInterval = Math.max(0, Math.floor(Number(botWinInterval) || 0));
    setBotCount(safeBotCount);
    setBotWinInterval(safeInterval);

    await fetch(`${API_BASE}/api/admin/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lobbyDuration: Number(lobbyDuration),
        cardPrice: Number(stakePerCard),
        minCardsToStart: Number(minCards),
        minPlayersToStart: Number(minCards),
        systemPercentage: Number(systemPercentage),
        ballCalloutSpeed: Number(ballCalloutSpeed) * 1000,
        referralBonusAmount: Number(referralBonus),
        wageringMultiplier: Number(wageringMultiplier),
        minDeposit: Number(minDeposit),
        minWithdrawal: Number(minWithdrawal),
        welcomeBonusAmount: Number(welcomeBonusAmount),
        firstDepositBonusPercent: Number(firstDepositBonusPercent),
        happyHourEnabled: Boolean(happyHourEnabled),
        happyHourBonusPercent: Number(happyHourBonusPercent),
        botCount: safeBotCount,
        botWinInterval: safeInterval,
        systemWinEnabled: stats.systemWinEnabled
      })
    });
    loadLiveStats();
    alert('Settings Applied Successfully!');
  };

  const handleResetLeaderboard = async () => {
    if (!confirm('Reset the Mon–Sun Top Winners Leaderboard now?')) return;
    try {
      await fetch(`${API_BASE}/api/admin/leaderboard/reset`, { method: 'POST' });
      alert('Weekly Leaderboard reset successfully!');
    } catch (e) {
      alert('Failed to reset leaderboard.');
    }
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

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#0A0D14] flex items-center justify-center p-6 font-sans">
        <div className="w-full max-w-sm bg-[#111726] border border-[#1E293B] rounded-2xl p-8 shadow-2xl text-center">
          <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <Lock className="w-8 h-8 text-amber-500" />
          </div>
          <h1 className="text-2xl font-black text-white mb-2 tracking-wider">MUSIKA BINGO SECURE LOGIN</h1>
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

  const activeInterval = Number(stats.botWinInterval ?? botWinInterval ?? 0);
  const isIntervalWinAuto =
    activeInterval > 0 &&
    (stats.gamesPlayedCount || 0) > 0 &&
    (stats.gamesPlayedCount || 0) % activeInterval === 0;

  return (
    <div className="min-h-screen bg-[#0A0D14] text-white p-6 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">

        {/* TOP HEADER & NAVIGATION */}
        <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] flex flex-wrap gap-4 justify-between items-center shadow-lg">
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-black text-amber-400 tracking-wider">MUSIKA BINGO COMMAND</h1>
            {happyHourEnabled && (
              <span className="flex items-center space-x-1 px-2.5 py-1 bg-purple-500/20 border border-purple-500/50 rounded-full text-purple-300 text-xs font-black">
                <Zap className="w-3.5 h-3.5" />
                <span>HAPPY HOUR +{happyHourBonusPercent}%</span>
              </span>
            )}
            {totalPendingCount > 0 && (
              <button
                onClick={() => setActiveTab('CASHIER')}
                className="flex items-center space-x-1.5 px-2.5 py-1 bg-red-500/20 border border-red-500/50 rounded-full text-red-400 text-xs font-black animate-pulse"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{totalPendingCount} Pending Action{totalPendingCount > 1 ? 's' : ''}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1 bg-[#0E131F] p-1 rounded-lg border border-[#222E44]">
            {(['DASHBOARD', 'USERS', 'CASHIER', 'HISTORY', 'SETTINGS'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`relative px-4 py-2 rounded text-xs font-bold transition-all flex items-center space-x-1.5 ${
                  activeTab === tab ? 'bg-amber-500 text-black shadow-md' : 'text-gray-400 hover:text-white'
                }`}
              >
                <span>{tab}</span>
                {tab === 'CASHIER' && totalPendingCount > 0 && (
                  <span className="relative flex items-center justify-center">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative px-1.5 py-0.5 text-[10px] font-black bg-red-600 text-white rounded-full leading-none">
                      {totalPendingCount}
                    </span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* DASHBOARD TAB */}
        {activeTab === 'DASHBOARD' && (
          <div className="space-y-6">
            {/* MULTI-BOT & CUSTOM WIN INTERVAL ENGINE */}
            <div className={`p-4 rounded-xl border space-y-4 transition-colors ${stats.systemWinEnabled || isIntervalWinAuto ? 'bg-amber-500/10 border-amber-500/50' : 'bg-[#111726] border-[#1E293B]'}`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center space-x-3">
                  <div className={`p-2.5 rounded-xl ${stats.systemWinEnabled || isIntervalWinAuto ? 'bg-amber-500 text-black' : 'bg-[#0E131F] text-gray-400'}`}>
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-black uppercase tracking-wider text-white">Multi-Bot & Auto-Win Engine</h2>
                      <span className={`px-2 py-0.5 text-[10px] font-black rounded uppercase ${stats.systemWinEnabled ? 'bg-emerald-500 text-black' : activeInterval > 0 ? 'bg-amber-500 text-black' : 'bg-gray-800 text-gray-400'}`}>
                        {stats.systemWinEnabled
                          ? 'MANUAL WIN ON'
                          : activeInterval > 0
                          ? `EVERY ${activeInterval} MATCH${activeInterval > 1 ? 'ES' : ''}`
                          : 'OFF (FAIR MODE)'}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-black rounded uppercase bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        {stats.activeBotsCount ?? stats.botCount ?? 0} / 10 BOTS ACTIVE
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Games Played: <strong className="text-white font-mono">{stats.gamesPlayedCount || 0}</strong> • Up to 10 bots join the lobby and win automatically every N matches.
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleToggleSystemWin}
                  className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-transform active:scale-95 shadow-lg ${
                    stats.systemWinEnabled
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-black shadow-emerald-500/20'
                      : 'bg-[#0E131F] hover:bg-[#1E293B] text-gray-300 border border-[#222E44]'
                  }`}
                >
                  {stats.systemWinEnabled ? 'Manual Bot Win: ON' : 'Manual Bot Win: OFF'}
                </button>
              </div>

              <form onSubmit={handleSaveBotSettings} className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t border-[#1E293B] text-xs items-end">
                <div>
                  <label className="text-gray-400 font-bold mb-1 block">Bots in Room (0 – 10)</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={botCount}
                    onChange={e => setBotCount(e.target.value)}
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="text-gray-400 font-bold mb-1 block">Bot Win Every N Matches (0 = Manual Only)</label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="number"
                      min="0"
                      value={botWinInterval}
                      onChange={e => setBotWinInterval(e.target.value)}
                      className="w-24 bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono"
                    />
                    {[
                      { label: 'Off (0)', val: 0 },
                      { label: 'Every 2', val: 2 },
                      { label: 'Every 3', val: 3 },
                      { label: 'Every 5', val: 5 }
                    ].map(preset => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => setBotWinInterval(preset.val)}
                        className={`px-3 py-2 rounded-lg font-bold transition-colors ${
                          Number(botWinInterval) === preset.val
                            ? 'bg-amber-500 text-black'
                            : 'bg-[#0E131F] text-gray-300 hover:text-white border border-[#222E44]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="bg-amber-500 hover:bg-amber-400 text-black font-black uppercase rounded-lg py-2.5 px-4 transition-transform active:scale-95"
                >
                  Apply Bot Rules
                </button>
              </form>
            </div>

            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center space-x-2">
                <Calendar className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-black uppercase tracking-widest text-gray-200">
                  1-Day Financial Analytics ({dashboardDate === getTodayDateString() ? 'Today' : dashboardDate})
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="date"
                  value={dashboardDate}
                  onChange={e => setDashboardDate(e.target.value)}
                  className="bg-[#0E131F] border border-[#222E44] rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                />
                {dashboardDate !== getTodayDateString() && (
                  <button
                    onClick={() => setDashboardDate(getTodayDateString())}
                    className="px-3 py-1.5 bg-amber-500/20 text-amber-400 hover:bg-amber-500 hover:text-black rounded-lg text-xs font-bold transition-colors"
                  >
                    Reset to Today
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gradient-to-br from-[#111726] to-[#0A0D14] p-5 rounded-xl border border-emerald-500/30 shadow-lg">
                <div className="flex items-center justify-between text-emerald-400 mb-2">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-emerald-500/20 rounded-lg"><TrendingUp className="w-5 h-5" /></div>
                    <span className="text-xs font-black uppercase tracking-widest">1-Day Deposits</span>
                  </div>
                  <span className="text-[10px] font-mono text-gray-400">{dashboardDate}</span>
                </div>
                <p className="text-3xl font-black mt-2 text-white">
                  {dashboardDayMetrics.deposits.toFixed(2)} <span className="text-sm text-gray-500">ETB</span>
                </p>
                <p className="text-xs text-gray-400 mt-2 font-bold">
                  All-Time Total: <span className="text-emerald-400 font-mono">{Number(stats.depAll || 0).toFixed(2)} ETB</span>
                </p>
              </div>

              <div className="bg-gradient-to-br from-[#111726] to-[#0A0D14] p-5 rounded-xl border border-red-500/30 shadow-lg">
                <div className="flex items-center justify-between text-red-400 mb-2">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-red-500/20 rounded-lg"><TrendingDown className="w-5 h-5" /></div>
                    <span className="text-xs font-black uppercase tracking-widest">1-Day Withdrawals</span>
                  </div>
                  <span className="text-[10px] font-mono text-gray-400">{dashboardDate}</span>
                </div>
                <p className="text-3xl font-black mt-2 text-white">
                  {dashboardDayMetrics.withdrawals.toFixed(2)} <span className="text-sm text-gray-500">ETB</span>
                </p>
                <p className="text-xs text-gray-400 mt-2 font-bold">
                  All-Time Total: <span className="text-red-400 font-mono">{Number(stats.withAll || 0).toFixed(2)} ETB</span>
                </p>
              </div>

              <div className="bg-gradient-to-br from-amber-500/20 to-[#111726] p-5 rounded-xl border border-amber-500 shadow-lg shadow-amber-500/10">
                <div className="flex items-center justify-between text-amber-500 mb-2">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-amber-500/20 rounded-lg"><ShieldAlert className="w-5 h-5" /></div>
                    <span className="text-xs font-black uppercase tracking-widest">1-Day House Profit</span>
                  </div>
                  <span className="text-[10px] font-mono text-amber-300">{dashboardDate}</span>
                </div>
                <p className="text-3xl font-black mt-2 text-amber-400">
                  {dashboardDayMetrics.houseProfit.toFixed(2)} <span className="text-sm text-amber-500/50">ETB</span>
                </p>
                <p className="text-xs text-amber-300/80 mt-2 font-bold">
                  All-Time Profit: <span className="text-amber-400 font-mono">{Number(stats.houseProfit || 0).toFixed(2)} ETB</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <div className="flex items-center space-x-2 text-emerald-400">
                  <Users className="w-4 h-4" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Active Players + Bots</span>
                </div>
                <p className="text-xl font-black mt-2">
                  {stats.activePlayers} <span className="text-xs text-blue-400 font-bold">(+{stats.activeBotsCount || 0} bots)</span>
                </p>
              </div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-amber-400"><DollarSign className="w-4 h-4" /><span className="text-[10px] font-bold uppercase tracking-wider">Current Pot</span></div><p className="text-xl font-black mt-2">{stats.totalPool} ETB</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-blue-400"><Clock className="w-4 h-4" /><span className="text-[10px] font-bold uppercase tracking-wider">Room Timer</span></div><p className="text-xl font-black mt-2">{stats.remainingTime}s</p></div>
              <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]"><div className="flex items-center space-x-2 text-purple-400"><Wallet className="w-4 h-4" /><span className="text-[10px] font-bold uppercase tracking-wider">Registered Users</span></div><p className="text-xl font-black mt-2">{stats.totalUsers || filteredUsers.length}</p></div>
            </div>

            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-black text-gray-300 uppercase tracking-widest">Live Connected Players</h2>
                <button onClick={() => setActiveTab('USERS')} className="text-xs font-bold text-amber-400 hover:underline">
                  Manage All Users & Balances →
                </button>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0E131F] text-gray-400">
                  <tr>
                    <th className="p-3 rounded-tl-lg">Name</th>
                    <th className="p-3">Cash Balance</th>
                    <th className="p-3">Bonus Balance</th>
                    <th className="p-3">Active Cards</th>
                    <th className="p-3 rounded-tr-lg text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {players.map(p => (
                    <tr key={p.id} className="hover:bg-[#0E131F] transition-colors">
                      <td className="p-3 font-bold">{p.username}</td>
                      <td className="p-3 text-emerald-400 font-mono">{Number(p.balance || 0).toFixed(2)} ETB</td>
                      <td className="p-3 text-purple-400 font-mono">{Number(p.bonusBalance || 0).toFixed(2)} ETB</td>
                      <td className="p-3 text-amber-400 font-mono">{p.cards}</td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => {
                            setEditingUser(p);
                            setEditMainBal(String(p.balance || 0));
                            setEditBonusBal(String(p.bonusBalance || 0));
                          }}
                          className="px-2.5 py-1 bg-[#1E293B] hover:bg-amber-500 hover:text-black rounded font-bold text-[10px] uppercase transition-colors"
                        >
                          Edit Balance
                        </button>
                      </td>
                    </tr>
                  ))}
                  {players.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-gray-500 font-bold uppercase">
                        No real players currently in the live room.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* USERS TAB */}
        {activeTab === 'USERS' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
                <h2 className="text-xs font-black text-amber-400 uppercase tracking-widest mb-3">Quick Balance Update by Telegram User ID</h2>
                <form onSubmit={handleDirectBalanceUpdate} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <input
                    value={manualUserId}
                    onChange={e => setManualUserId(e.target.value)}
                    placeholder="Telegram User ID"
                    className="bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono"
                    required
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={manualMainBal}
                    onChange={e => setManualMainBal(e.target.value)}
                    placeholder="Cash Balance (ETB)"
                    className="bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={manualBonusBal}
                    onChange={e => setManualBonusBal(e.target.value)}
                    placeholder="Bonus Balance (ETB)"
                    className="bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono"
                  />
                  <button
                    type="submit"
                    className="bg-amber-500 hover:bg-amber-400 text-black font-black uppercase rounded-lg py-2.5 px-4 transition-transform active:scale-95"
                  >
                    Apply Balance
                  </button>
                </form>
              </div>

              <div className="bg-[#111726] p-4 rounded-xl border border-purple-500/30">
                <h2 className="text-xs font-black text-purple-400 uppercase tracking-widest mb-3 flex items-center">
                  <Gift className="w-3.5 h-3.5 mr-1.5" />
                  Send Bonus to All Users at Once
                </h2>
                <form onSubmit={handleBulkBonusAll} className="flex gap-2 text-xs">
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={bulkBonusAmount}
                    onChange={e => setBulkBonusAmount(e.target.value)}
                    placeholder="Bonus Amount (ETB)"
                    className="flex-1 bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono"
                    required
                  />
                  <button
                    type="submit"
                    className="bg-purple-500 hover:bg-purple-400 text-white font-black uppercase rounded-lg py-2.5 px-4 transition-transform active:scale-95 whitespace-nowrap"
                  >
                    Send All
                  </button>
                </form>
              </div>
            </div>

            <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search by @username, User ID, or phone..."
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded-xl pl-9 pr-4 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'ALL', label: 'All Users' },
                    { id: 'ONLINE', label: 'Online Now' },
                    { id: 'HAS_BALANCE', label: 'Has Cash' },
                    { id: 'HAS_BONUS', label: 'Has Bonus' }
                  ] as const).map(f => (
                    <button
                      key={f.id}
                      onClick={() => setUserFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        userFilter === f.id ? 'bg-amber-500 text-black' : 'bg-[#0E131F] text-gray-400 hover:text-white border border-[#222E44]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#0E131F] text-gray-400">
                    <tr>
                      <th className="p-3 rounded-tl-lg">User ID</th>
                      <th className="p-3">Username</th>
                      <th className="p-3">Phone</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Cash Balance</th>
                      <th className="p-3">Bonus Balance</th>
                      <th className="p-3 rounded-tr-lg text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]">
                    {filteredUsers.map(u => (
                      <tr key={u.id} className="hover:bg-[#0E131F] transition-colors">
                        <td className="p-3 font-mono text-gray-400">{u.id}</td>
                        <td className="p-3 font-bold text-white">{u.username}</td>
                        <td className="p-3 font-mono">
                          {u.phoneNumber ? (
                            <span className="text-blue-400 font-bold">{u.phoneNumber}</span>
                          ) : (
                            <span className="text-gray-600 text-[10px] uppercase font-bold">Not Verified</span>
                          )}
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${u.isOnline ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-800 text-gray-400'}`}>
                            {u.isOnline ? 'ONLINE' : 'OFFLINE'}
                          </span>
                        </td>
                        <td className="p-3 text-emerald-400 font-mono font-bold">{Number(u.balance || 0).toFixed(2)} ETB</td>
                        <td className="p-3 text-purple-400 font-mono font-bold">{Number(u.bonusBalance || 0).toFixed(2)} ETB</td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center space-x-2">
                            <button
                              onClick={() => {
                                setEditingUser(u);
                                setEditMainBal(String(u.balance || 0));
                                setEditBonusBal(String(u.bonusBalance || 0));
                              }}
                              className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500 text-amber-400 hover:text-black font-black rounded-lg text-[10px] uppercase transition-colors"
                            >
                              Update Balance
                            </button>
                            <button
                              onClick={() => handleDeleteUser(u)}
                              title="Delete User"
                              className="p-1.5 bg-red-500/15 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/30 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-gray-500 font-bold uppercase">
                          No matching users found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* CASHIER TAB */}
        {activeTab === 'CASHIER' && (
          <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B]">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <h2 className="text-sm font-black text-amber-400 uppercase tracking-widest">Pending Financial Requests</h2>
              <div className="flex space-x-2 text-xs font-bold">
                <span className="px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  Pending Deposits: {pendingDepositsCount}
                </span>
                <span className="px-3 py-1 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400">
                  Pending Withdrawals: {pendingWithdrawsCount}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {transactions.map(tx => (
                <div key={tx.id} className="p-4 bg-[#0E131F] border border-[#1E293B] rounded-xl flex flex-wrap items-center justify-between gap-4 text-xs transition-colors hover:border-gray-600">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className={`px-2.5 py-1 rounded-md font-bold uppercase tracking-wider ${tx.type === 'DEPOSIT' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>{tx.type}</span>
                      <span className="font-black text-white text-lg font-mono">{tx.amount} ETB</span>
                      <span className="text-[10px] text-gray-500 font-mono">{new Date(tx.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="text-gray-400 mt-2 space-y-1">
                      <p>Player: <strong className="text-white">@{tx.username}</strong> <span className="text-gray-500 font-mono">(ID: {tx.userId})</span></p>
                      <p>Method: <span className="text-blue-400 font-bold">{tx.paymentMethod || 'N/A'}</span></p>
                      <p>Ref / Account: <span className="text-amber-400 font-mono">{tx.transactionRef || tx.accountDetails || 'None'}</span></p>
                      {tx.screenshot && (
                        <button
                          onClick={() => setPreviewImage(tx.screenshot)}
                          className="mt-1 inline-flex items-center space-x-1 text-emerald-400 hover:underline font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Payment Screenshot</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col space-y-2">
                    <button onClick={() => handleTx(tx.id, 'approve')} className="px-6 py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-black rounded-lg transition-transform active:scale-95 shadow-lg shadow-emerald-500/20">APPROVE</button>
                    <button onClick={() => handleTx(tx.id, 'reject')} className="px-6 py-2 bg-[#1E293B] hover:bg-red-500 hover:text-white text-gray-400 font-bold rounded-lg transition-transform active:scale-95">REJECT & DELETE</button>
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

        {/* HISTORY TAB (ACCEPTED TRANSACTIONS ONLY) */}
        {activeTab === 'HISTORY' && (
          <div className="bg-[#111726] p-4 rounded-xl border border-[#1E293B] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
              <div>
                <h2 className="text-sm font-black text-gray-200 uppercase tracking-widest">
                  Approved Transaction History ({historyDate === getTodayDateString() ? 'Today' : historyDate})
                </h2>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Showing {filteredHistory.length} accepted record(s) (Rejected requests are discarded to save DB storage).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'DEPOSIT', 'WITHDRAW'] as const).map(type => (
                  <button
                    key={type}
                    onClick={() => setHistoryTypeFilter(type)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      historyTypeFilter === type ? 'bg-amber-500 text-black' : 'bg-[#0E131F] text-gray-400 hover:text-white border border-[#222E44]'
                    }`}
                  >
                    {type}
                  </button>
                ))}

                <input
                  type="date"
                  value={historyDate}
                  onChange={e => setHistoryDate(e.target.value)}
                  className="bg-[#0E131F] border border-[#222E44] rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                />

                {historyDate !== getTodayDateString() && (
                  <button
                    onClick={() => setHistoryDate(getTodayDateString())}
                    className="px-3 py-1.5 bg-amber-500/20 text-amber-400 hover:bg-amber-500 hover:text-black rounded-lg text-xs font-bold transition-colors"
                  >
                    Today
                  </button>
                )}
              </div>
            </div>

            <table className="w-full text-xs text-left">
              <thead className="bg-[#0E131F] text-gray-400">
                <tr>
                  <th className="p-3 rounded-tl-lg">Time</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Player</th>
                  <th className="p-3">Ref / Details</th>
                  <th className="p-3 rounded-tr-lg">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {filteredHistory.map(tx => (
                  <tr key={tx.id} className="hover:bg-[#0E131F] transition-colors">
                    <td className="p-3 text-gray-400 font-mono">{new Date(tx.createdAt).toLocaleTimeString()}</td>
                    <td className={`p-3 font-bold uppercase tracking-wider ${tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-red-400'}`}>{tx.type}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-400">
                        {tx.status}
                      </span>
                    </td>
                    <td className="p-3 text-white font-bold">@{tx.username}</td>
                    <td className="p-3 text-gray-400 font-mono">{tx.transactionRef || tx.accountDetails || '-'}</td>
                    <td className="p-3 text-white font-mono text-sm font-bold">{tx.amount} ETB</td>
                  </tr>
                ))}
                {filteredHistory.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-500 font-bold uppercase">
                      No approved transactions recorded on {historyDate}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'SETTINGS' && (
          <div className="space-y-6">
            <div className="bg-[#111726] p-5 rounded-xl border border-[#1E293B] shadow-lg">
              <h2 className="text-sm font-black text-amber-400 uppercase tracking-widest mb-5 border-b border-[#1E293B] pb-3">Casino Engine, Cashier Limits & Bonus Promotions</h2>
              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* CASHIER LIMITS & REFERRAL */}
                  <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl space-y-4">
                    <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-2 flex items-center"><Wallet className="w-4 h-4 mr-2" /> Cashier & Referral</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs text-gray-400 mb-1 block">Min Deposit (ETB)</label>
                        <input type="number" value={minDeposit} onChange={e => setMinDeposit(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                      </div>
                      <div>
                        <label className="text-xs text-gray-400 mb-1 block">Min Withdraw (ETB)</label>
                        <input type="number" value={minWithdrawal} onChange={e => setMinWithdrawal(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">Referral Bonus (ETB)</label>
                      <input type="number" value={referralBonus} onChange={e => setReferralBonus(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                    </div>
                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">Wagering Multiplier (x)</label>
                      <input type="number" value={wageringMultiplier} onChange={e => setWageringMultiplier(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                      <p className="text-[10px] text-gray-500 mt-1">Bonus × {wageringMultiplier}x wagered unlocks to Cash.</p>
                    </div>
                  </div>

                  {/* PROMOTIONS: WELCOME BONUS, DEPOSIT BONUS & HAPPY HOUR */}
                  <div className="p-4 bg-purple-500/5 border border-purple-500/20 rounded-xl space-y-4">
                    <h3 className="text-xs font-bold text-purple-400 uppercase tracking-wider mb-2 flex items-center"><Gift className="w-4 h-4 mr-2" /> Bonuses & Happy Hour</h3>
                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">New User Welcome Bonus (ETB)</label>
                      <input type="number" min="0" value={welcomeBonusAmount} onChange={e => setWelcomeBonusAmount(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                      <p className="text-[10px] text-gray-500 mt-1">Set to 0 to disable. Credited once to new accounts.</p>
                    </div>
                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">Deposit Bonus (% – All Users)</label>
                      <input type="number" min="0" value={firstDepositBonusPercent} onChange={e => setFirstDepositBonusPercent(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                      <p className="text-[10px] text-gray-500 mt-1">Applied automatically on every deposit for all users.</p>
                    </div>
                    <div className="pt-1 border-t border-purple-500/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-purple-300 flex items-center"><Zap className="w-3.5 h-3.5 mr-1" /> Happy Hour Mode</span>
                        <button
                          type="button"
                          onClick={() => setHappyHourEnabled(!happyHourEnabled)}
                          className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase transition-colors ${
                            happyHourEnabled ? 'bg-purple-500 text-white' : 'bg-[#0E131F] text-gray-400 border border-[#222E44]'
                          }`}
                        >
                          {happyHourEnabled ? 'ACTIVE (ON)' : 'OFF'}
                        </button>
                      </div>
                      <div>
                        <label className="text-xs text-gray-400 mb-1 block">Happy Hour Extra Bonus (%)</label>
                        <input type="number" min="0" value={happyHourBonusPercent} onChange={e => setHappyHourBonusPercent(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" />
                      </div>
                    </div>
                  </div>

                  {/* GAME MECHANICS & BOTS */}
                  <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-xl space-y-4">
                    <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2 flex items-center"><Settings className="w-4 h-4 mr-2" /> Game Mechanics & Bots</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div><label className="text-xs text-gray-400 mb-1 block">Card Price (ETB)</label><input type="number" value={stakePerCard} onChange={e => setStakePerCard(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">House Edge (%)</label><input type="number" value={systemPercentage} onChange={e => setSystemPercentage(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">Lobby Timer (s)</label><input type="number" value={lobbyDuration} onChange={e => setLobbyDuration(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">Ball Speed (s)</label><input type="number" step="0.5" value={ballCalloutSpeed} onChange={e => setBallCalloutSpeed(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">Bots Count (0–10)</label><input type="number" min="0" max="10" value={botCount} onChange={e => setBotCount(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div><label className="text-xs text-gray-400 mb-1 block">Bot Win Every N</label><input type="number" min="0" value={botWinInterval} onChange={e => setBotWinInterval(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                      <div className="col-span-2"><label className="text-xs text-gray-400 mb-1 block">Min Cards To Start</label><input type="number" value={minCards} onChange={e => setMinCards(e.target.value)} className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-2.5 text-white font-mono" /></div>
                    </div>
                  </div>
                </div>
                <button type="submit" className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-widest rounded-xl transition-transform active:scale-95 shadow-lg shadow-amber-500/20">
                  Save All Casino Rules
                </button>
                <button
                  type="button"
                  onClick={handleResetLeaderboard}
                  className="w-full py-2.5 bg-red-500/15 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/40 font-black text-xs uppercase tracking-widest rounded-xl transition-colors"
                >
                  Reset Weekly Leaderboard Now (Auto-resets Mon 00:00)
                </button>
              </form>
            </div>

            {/* PAYMENT METHODS */}
            <div className="bg-[#111726] p-5 rounded-xl border border-[#1E293B]">
              <h2 className="text-sm font-black text-blue-400 uppercase tracking-widest mb-4">{editingAccId ? 'Edit' : 'Add'} Payment Gateway</h2>
              <form onSubmit={handleSaveAccount} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs mb-8 p-4 bg-[#0E131F] rounded-xl border border-[#1E293B]">
                <div>
                  <label className="text-gray-400 font-bold mb-1 block">Direction</label>
                  <select value={accForm.type} onChange={e => setAccForm({ ...accForm, type: e.target.value })} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 text-white">
                    <option value="DEPOSIT">Deposit</option>
                    <option value="WITHDRAW">Withdraw</option>
                  </select>
                </div>
                <div>
                  <label className="text-gray-400 font-bold mb-1 block">Provider (e.g. Telebirr)</label>
                  <input value={accForm.provider} onChange={e => setAccForm({ ...accForm, provider: e.target.value })} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 text-white" required />
                </div>

                {accForm.type === 'DEPOSIT' ? (
                  <>
                    <div>
                      <label className="text-gray-400 font-bold mb-1 block">Account Number</label>
                      <input value={accForm.accountNumber} onChange={e => setAccForm({ ...accForm, accountNumber: e.target.value })} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 font-mono text-white" required />
                    </div>
                    <div>
                      <label className="text-gray-400 font-bold mb-1 block">Holder Name</label>
                      <input value={accForm.accountName} onChange={e => setAccForm({ ...accForm, accountName: e.target.value })} className="w-full bg-[#111726] border border-[#222E44] rounded-lg p-2.5 text-white" required />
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
                  {editingAccId && <button type="button" onClick={() => { setEditingAccId(null); setAccForm({ type: 'DEPOSIT', provider: '', accountNumber: '', accountName: '', instructions: '' }); }} className="p-2.5 bg-gray-600 rounded-lg text-white"><X className="w-4 h-4" /></button>}
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {paymentAccounts.map(acc => (
                  <div key={acc.id} className="p-4 bg-[#0E131F] border border-[#1E293B] rounded-xl flex justify-between items-center text-sm shadow-md">
                    <div>
                      <span className={`px-2 py-1 text-[10px] uppercase tracking-wider rounded font-black ${acc.type === 'DEPOSIT' ? 'text-emerald-400 bg-emerald-400/10' : 'text-amber-400 bg-amber-400/10'}`}>{acc.type}</span>
                      <p className="font-bold text-white mt-3">
                        {acc.provider}
                        {acc.type === 'DEPOSIT' && (
                          <>
                            <span className="text-gray-500 mx-1">•</span>
                            <span className="font-mono text-blue-400">{acc.accountNumber}</span>
                          </>
                        )}
                      </p>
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

        {/* MODAL: EDIT USER BALANCE */}
        {editingUser && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
            <div className="bg-[#111726] border border-[#1E293B] rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-amber-400 uppercase tracking-wider">
                  Update Balance: {editingUser.username}
                </h3>
                <button onClick={() => setEditingUser(null)} className="text-gray-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-gray-400 font-mono">User ID: {editingUser.id}</p>
              <form onSubmit={handleUpdateUserBalance} className="space-y-4 text-xs">
                <div>
                  <label className="text-gray-400 font-bold mb-1 block">Main Cash Balance (ETB)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editMainBal}
                    onChange={e => setEditMainBal(e.target.value)}
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-3 text-white font-mono text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="text-gray-400 font-bold mb-1 block">Bonus Balance (ETB)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editBonusBal}
                    onChange={e => setEditBonusBal(e.target.value)}
                    className="w-full bg-[#0E131F] border border-[#222E44] rounded-lg p-3 text-white font-mono text-sm"
                    required
                  />
                </div>
                <div className="flex space-x-2 pt-2">
                  <button type="submit" className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase rounded-xl">
                    Save Changes
                  </button>
                  <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-3 bg-[#1E293B] text-gray-300 font-bold rounded-xl">
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: SCREENSHOT PREVIEW */}
        {previewImage && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50" onClick={() => setPreviewImage(null)}>
            <div className="bg-[#111726] border border-[#1E293B] rounded-2xl p-4 max-w-lg w-full space-y-3" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-amber-400">Deposit Screenshot Proof</span>
                <button onClick={() => setPreviewImage(null)} className="text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
              </div>
              <img src={previewImage} alt="Payment Proof" className="w-full max-h-[70vh] object-contain rounded-xl bg-black" />
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
