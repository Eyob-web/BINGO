import React from 'react';
import { Home, Gamepad2, Wallet, User } from 'lucide-react';

export type NavTab = 'LOBBY' | 'GAME' | 'WALLET' | 'PROFILE';

interface BottomNavProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentTab, onSelectTab }) => {
  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 flex items-center justify-around py-2.5 bg-[#0B0F15] border-t border-[#182132]">
      <button
        onClick={() => onSelectTab('LOBBY')}
        className={`flex flex-col items-center space-y-1 transition-colors ${
          currentTab === 'LOBBY' ? 'text-[#F59E0B]' : 'text-gray-500 hover:text-gray-300'
        }`}
      >
        <Home className="w-5 h-5" />
        <span className="text-[10px] font-bold">Lobby</span>
      </button>

      <button
        onClick={() => onSelectTab('GAME')}
        className={`flex flex-col items-center space-y-1 transition-colors ${
          currentTab === 'GAME' ? 'text-[#F59E0B]' : 'text-gray-500 hover:text-gray-300'
        }`}
      >
        <Gamepad2 className="w-5 h-5" />
        <span className="text-[10px] font-bold">Live game</span>
      </button>

      <button
        onClick={() => onSelectTab('WALLET')}
        className={`flex flex-col items-center space-y-1 transition-colors ${
          currentTab === 'WALLET' ? 'text-[#F59E0B]' : 'text-gray-500 hover:text-gray-300'
        }`}
      >
        <Wallet className="w-5 h-5" />
        <span className="text-[10px] font-bold">Wallet</span>
      </button>

      <button
        onClick={() => onSelectTab('PROFILE')}
        className={`flex flex-col items-center space-y-1 transition-colors ${
          currentTab === 'PROFILE' ? 'text-[#F59E0B]' : 'text-gray-500 hover:text-gray-300'
        }`}
      >
        <User className="w-5 h-5" />
        <span className="text-[10px] font-bold">Profile</span>
      </button>
    </nav>
  );
};