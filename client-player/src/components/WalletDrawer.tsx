import { useState, useEffect } from 'react';
import { X } from 'lucide-react';

export const WalletDrawer = ({ isOpen, onClose, onDeposit, onWithdraw, initialTab = 'DEPOSIT' }: any) => {
  const [tab, setTab] = useState<'DEPOSIT' | 'WITHDRAW'>(initialTab);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Telebirr');

  useEffect(() => { if (isOpen) setTab(initialTab); }, [isOpen, initialTab]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-[#121824] rounded-t-3xl border-t border-[#1E293B] p-6 animate-in slide-in-from-bottom-10">
         <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-white">Cashier</h2>
            <button onClick={onClose} className="p-2 bg-[#182132] rounded-full text-gray-400"><X className="w-5 h-5"/></button>
         </div>
         
         <div className="flex bg-[#0A0D14] p-1 rounded-xl mb-6 border border-[#1E293B]">
            <button onClick={() => setTab('DEPOSIT')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'text-gray-400'}`}>Deposit</button>
            <button onClick={() => setTab('WITHDRAW')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase ${tab === 'WITHDRAW' ? 'bg-[#1E293B] text-white' : 'text-gray-400'}`}>Withdraw</button>
         </div>

         <div>
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Amount (ETB)</label>
            <input type="number" value={amount} onChange={e=>setAmount(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-lg mb-4" placeholder="0.00" />
            
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Payment Method</label>
            <select value={method} onChange={e=>setMethod(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white mb-6">
               <option value="Telebirr">Telebirr</option>
               <option value="CBE">CBE Birr</option>
            </select>

            <button onClick={() => {
               if(tab === 'DEPOSIT') onDeposit(Number(amount), method, 'REQ_'+Date.now());
               else onWithdraw(Number(amount), method, 'ACC_'+Date.now());
               setAmount('');
               onClose();
            }} className={`w-full py-4 rounded-xl font-black uppercase tracking-wider ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'bg-[#1E293B] text-white border border-[#2A374E]'}`}>
               Submit {tab}
            </button>
         </div>
      </div>
    </div>
  );
}