import React, { useEffect, useRef, useState } from 'react';
import { Crown, Check, Volume2, VolumeX } from 'lucide-react';
import { numberToAmharicPhonetic, numberToAmharicFidel } from '../utils/amharicNumbers';

interface LiveGameViewProps {
  drawnNumbers: number[];
  lastBall: number | null;
  myCards: { cardId: number; grid: number[][] }[];
}

export const LiveGameView: React.FC<LiveGameViewProps> = ({
  drawnNumbers,
  lastBall,
  myCards,
}) => {
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const announcedBallsRef = useRef<Set<number>>(new Set());
  const drawnSet = new Set(drawnNumbers);

  const getBallLetter = (n: number | null) => {
    if (!n) return '';
    if (n <= 15) return 'B';
    if (n <= 30) return 'I';
    if (n <= 45) return 'N';
    if (n <= 60) return 'G';
    return 'O';
  };

  // THIS FIXES THE AUDIO: Tries MP3 playback first for Telegram Mobile compatibility, falls back to TTS
  useEffect(() => {
    if (!lastBall || isAudioMuted) return;
    if (announcedBallsRef.current.has(lastBall)) return;
    announcedBallsRef.current.add(lastBall);

    try {
      // Attempt to play native Python edge-tts MP3 audio (highly supported on mobile)
      const audioFile = new Audio(`/audio/${lastBall}.mp3`);
      audioFile.play().catch((err) => {
        console.warn("Native audio blocked or missing, falling back to TTS:", err);
        // Fallback to traditional Web Speech API TTS
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const letter = getBallLetter(lastBall);
          const phoneticNumber = numberToAmharicPhonetic(lastBall);
          const callout = new SpeechSynthesisUtterance(`${letter}... ${phoneticNumber}`);
          callout.lang = 'en-US';
          callout.rate = 0.9;
          callout.pitch = 1.0;
          window.speechSynthesis.speak(callout);
        }
      });
    } catch (err) {
      console.error("Audio playback failed", err);
    }
  }, [lastBall, isAudioMuted]);

  const columns = [
    { label: 'B', color: 'text-blue-400' },
    { label: 'I', color: 'text-purple-400' },
    { label: 'N', color: 'text-pink-400' },
    { label: 'G', color: 'text-[#10B981]' },
    { label: 'O', color: 'text-[#F59E0B]' },
  ];

  const cardCount = myCards.length;
  const isMulti = cardCount >= 2;
  const isQuad = cardCount >= 3;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#0B0F15] p-2 space-y-1.5 select-none">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#121824] border border-[#222E44] rounded-xl shrink-0">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-[#10B981] animate-ping" />
          <span className="text-[10px] uppercase font-bold text-[#10B981]">LIVE DRAW</span>
          <span className="text-[10px] text-gray-400">({cardCount} {cardCount === 1 ? 'card' : 'cards'})</span>
        </div>

        <div className="flex items-center space-x-2">
          <div className="w-9 h-9 rounded-full bg-gradient-to-b from-[#FCD34D] to-[#F59E0B] p-0.5 shadow-md shadow-[#F59E0B]/30 flex items-center justify-center text-black font-black text-sm">
            {getBallLetter(lastBall)}{lastBall || '--'}
          </div>
          {lastBall && (
            <span className="text-[11px] font-bold text-[#F59E0B]">
              {numberToAmharicFidel(lastBall)}
            </span>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-[10px] text-gray-400 font-semibold">{drawnNumbers.length}/75</span>
          <button
            onClick={() => setIsAudioMuted(!isAudioMuted)}
            className="p-1 rounded-lg bg-[#182132] text-gray-300 hover:text-white transition-colors"
            title={isAudioMuted ? 'Unmute' : 'Mute'}
          >
            {isAudioMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-red-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#10B981]" />
            )}
          </button>
        </div>
      </div>

      <div
        className={`flex-1 grid gap-1.5 min-h-0 ${
          cardCount === 1
            ? 'grid-cols-1 max-w-xs mx-auto w-full'
            : cardCount === 2
            ? 'grid-cols-2'
            : 'grid-cols-2 grid-rows-2'
        }`}
      >
        {myCards.map((c) => (
          <div
            key={c.cardId}
            className={`bg-[#121824] border border-[#222E44] rounded-xl flex flex-col justify-between overflow-hidden shadow-md ${
              isQuad ? 'p-1' : isMulti ? 'p-1.5' : 'p-2.5'
            }`}
          >
            <div className="flex items-center justify-between px-1 mb-0.5 shrink-0">
              <span className={`font-black text-[#F59E0B] ${isQuad ? 'text-[9px]' : 'text-xs'}`}>
                Card #{c.cardId}
              </span>
              <span className={`text-gray-500 font-semibold ${isQuad ? 'text-[8px]' : 'text-[10px]'}`}>
                HAGERE
              </span>
            </div>

            <div className="grid grid-cols-5 gap-0.5 text-center font-black shrink-0 mb-0.5">
              {columns.map((col) => (
                <div
                  key={col.label}
                  className={`rounded bg-[#182132] ${col.color} ${
                    isQuad ? 'py-0 text-[8px]' : 'py-0.5 text-[10px]'
                  }`}
                >
                  {col.label}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-5 gap-0.5 flex-2 min-h-0">
              {c.grid.map((row, r) =>
                row.map((val, colIdx) => {
                  const isCenter = r === 2 && colIdx === 2;
                  const isDaubed = isCenter || drawnSet.has(val);

                  if (isCenter) {
                    return (
                      <div
                        key="center-free"
                        className="rounded bg-[#2B2111] border border-[#F59E0B]/70 flex flex-col items-center justify-center text-[#F59E0B] aspect-square"
                      >
                        <Crown className={isQuad ? 'w-2 h-2 fill-[#F59E0B]' : 'w-3 h-3 fill-[#F59E0B]'} />
                        <span className="text-[6px] font-black leading-none">FREE</span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${r}-${colIdx}`}
                      className={`relative rounded flex items-center justify-center font-black aspect-square transition-colors duration-200 ${
                        isQuad ? 'text-[9px]' : isMulti ? 'text-[11px]' : 'text-sm'
                      } ${
                        isDaubed
                          ? 'bg-[#10B981] border border-[#10B981] text-black shadow-sm font-black'
                          : 'bg-[#141A26] border border-[#222E44] text-white'
                      }`}
                    >
                      {val}
                      {isDaubed && (
                        <Check
                          className={`stroke-[4] absolute bottom-0.5 right-0.5 opacity-60 ${
                            isQuad ? 'w-1.5 h-1.5' : 'w-2 h-2'
                          }`}
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};