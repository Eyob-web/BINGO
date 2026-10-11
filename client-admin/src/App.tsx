// client-admin/src/App.tsx
import React, { useState, useEffect } from 'react';
import { Shield, RefreshCw } from 'lucide-react';

const API_BASE =
  typeof window !== 'undefined' && window.location.hostname === 'localhost'
    ? 'http://localhost:4000'
    : 'https://hagere-bingo-server.onrender.com';

export default function AdminApp() {
  const [stats, setStats] = useState({
    activePlayers: 0,
    totalPool: 0,
    currentRound: 'LOBBY',
  });
  const [loading, setLoading] = useState(false);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/stats`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to fetch admin stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  return (
    <div className="min-h-screen bg-[#0B0F15] text-white p-6">
      <header className="flex items-center justify-between border-b border-[#1E293B] pb-4 mb-6">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-black flex items-center justify-center font-black">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-wide">GOJJO BINGO ADMIN</h1>
            <p className="text-xs text-gray-400">Management & Audit Portal</p>
          </div>
        </div>

        <button
          onClick={fetchStats}
          disabled={loading}
          className="flex items-center space-x-2 px-4 py-2 bg-[#1E293B] hover:bg-[#2A374E] rounded-xl text-xs font-bold transition active:scale-95 border border-[#334155]"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </header>

      <main className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-[#121824] border border-[#1E293B]">
          <span className="text-xs text-gray-400 uppercase font-bold">Room Status</span>
          <div className="text-2xl font-black font-mono text-amber-400 mt-1">
            {stats.currentRound}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#121824] border border-[#1E293B]">
          <span className="text-xs text-gray-400 uppercase font-bold">Active Players</span>
          <div className="text-2xl font-black font-mono text-blue-400 mt-1">
            {stats.activePlayers}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#121824] border border-[#1E293B]">
          <span className="text-xs text-gray-400 uppercase font-bold">Current Pool</span>
          <div className="text-2xl font-black font-mono text-emerald-400 mt-1">
            {Number(stats.totalPool).toFixed(2)} ETB
          </div>
        </div>
      </main>
    </div>
  );
}