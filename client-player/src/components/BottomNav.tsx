// client-player/src/components/BottomNav.tsx
import React from 'react';
import { Home, Gamepad2, Wallet } from 'lucide-react';

interface BottomNavProps {
  currentTab: 'LOBBY' | 'GAME' | 'WALLET';
  onSelectTab: (tab: 'LOBBY' | 'GAME' | 'WALLET') => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentTab, onSelectTab }) => {
  return (
    <nav className="flex items-center justify-around py-2.5 bg-[#0B0F15] border-t border-[#182132]">
      <button
        onClick={() => onSelectTab('LOBBY')}
        className={`flex flex-col items-center space-y-1 ${
          currentTab === 'LOBBY' ? 'text-[#F59E0B]' : 'text-gray-500'
        }`}
      >
        <Home className="w-5 h-5" />
        <span className="text-[10px] font-bold">Lobby</span>
      </button>

      <button
        onClick={() => onSelectTab('GAME')}
        className={`flex flex-col items-center space-y-1 ${
          currentTab === 'GAME' ? 'text-[#F59E0B]' : 'text-gray-500'
        }`}
      >
        <Gamepad2 className="w-5 h-5" />
        <span className="text-[10px] font-bold">Live game</span>
      </button>

      <button
        onClick={() => onSelectTab('WALLET')}
        className={`flex flex-col items-center space-y-1 ${
          currentTab === 'WALLET' ? 'text-[#F59E0B]' : 'text-gray-500'
        }`}
      >
        <Wallet className="w-5 h-5" />
        <span className="text-[10px] font-bold">Wallet</span>
      </button>
    </nav>
  );
};