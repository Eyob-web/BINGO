// client-player/src/components/RoomMetaBar.tsx
import React from 'react';

interface RoomMetaBarProps {
  stake: number;
  roomNumber?: string;
  statusLabel?: string;
}

export const RoomMetaBar: React.FC<RoomMetaBarProps> = ({ 
  stake = 10, 
  roomNumber = "1842", 
  statusLabel = "JOINING" 
}) => {
  return (
    <div className="flex items-center justify-center space-x-6 py-2 bg-[#0E131C] text-[11px] font-semibold border-b border-[#182132]">
      <div className="text-gray-400">
        STAKE <span className="text-white font-bold ml-1">{stake} ETB</span>
      </div>
      <div className="text-gray-600">•</div>
      <div className="text-gray-400">
        ROOM <span className="text-white font-bold ml-1">#{roomNumber}</span>
      </div>
      <div className="text-gray-600">•</div>
      <div className="flex items-center space-x-1.5">
        <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
        <span className="text-[#10B981] tracking-wider uppercase text-[10px] font-bold">{statusLabel}</span>
      </div>
    </div>
  );
};