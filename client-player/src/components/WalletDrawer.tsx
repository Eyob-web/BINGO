import { useState, useEffect } from 'react';

export const WalletDrawer = ({ isOpen, onClose, onDeposit, onWithdraw, initialTab = 'DEPOSIT', paymentMethods = [] }: any) => {
  const [tab, setTab] = useState<'DEPOSIT' | 'WITHDRAW'>(initialTab === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('');
  
  const [txRef, setTxRef] = useState('');
  const [screenshot, setScreenshot] = useState<string | undefined>(undefined);

  const [withdrawAccountName, setWithdrawAccountName] = useState('');
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState('');

  let safePaymentMethods: any[] = [];
  try {
    if (Array.isArray(paymentMethods)) safePaymentMethods = paymentMethods;
    else if (paymentMethods && typeof paymentMethods === 'object' && Array.isArray(paymentMethods.accounts)) safePaymentMethods = paymentMethods.accounts;
  } catch (e) {
    safePaymentMethods = [];
  }

  const availableMethods = safePaymentMethods.filter((m: any) => m && typeof m === 'object' && m.type === tab);

  useEffect(() => { 
    if (isOpen) { 
      setTab(initialTab === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT'); 
      setAmount(''); setTxRef(''); setScreenshot(undefined); 
      setWithdrawAccountName(''); setWithdrawAccountNumber('');
      if (availableMethods.length > 0 && availableMethods[0].provider) setMethod(String(availableMethods[0].provider));
      else setMethod('None');
    } 
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab]); 

  if (!isOpen) return null;

  return (
    // REMOVED backdrop-blur and animations. Using a safe rgba background to fix the Mac rendering bug.
    <div className="absolute inset-0 z-50 flex flex-col justify-end bg-[rgba(0,0,0,0.85)]">
      <div className="bg-[#121824] rounded-t-3xl border-t border-[#1E293B] p-6 max-h-[90vh] overflow-y-auto">
         <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-white">Cashier</h2>
            <button onClick={onClose} className="p-2 bg-[#182132] rounded-full text-gray-400">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
         </div>
         
         <div className="flex bg-[#0A0D14] p-1 rounded-xl mb-6 border border-[#1E293B]">
            <button onClick={() => setTab('DEPOSIT')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'text-gray-400'}`}>Deposit</button>
            <button onClick={() => setTab('WITHDRAW')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase ${tab === 'WITHDRAW' ? 'bg-[#1E293B] text-white' : 'text-gray-400'}`}>Withdraw</button>
         </div>

         <div>
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Amount (ETB)</label>
            <input type="number" value={amount} onChange={e=>setAmount(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-lg mb-4" placeholder="0.00" />
            
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Payment Method</label>
            <select value={method} onChange={e=>setMethod(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white mb-4">
               {availableMethods.length > 0 ? availableMethods.map((m: any, idx: number) => (
                   <option key={`method-${idx}`} value={String(m.provider || '')}>{String(m.provider || 'Unknown')} - {String(m.accountName || 'Unknown')}</option>
                 )) : <option value="None">No methods available</option>}
            </select>

            {tab === 'DEPOSIT' ? (
              <>
                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Transaction Ref (ID)</label>
                <input type="text" value={txRef} onChange={e=>setTxRef(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-4" placeholder="e.g. 7FT39K..." />
              </>
            ) : (
              <>
                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Account Holder Name</label>
                <input type="text" value={withdrawAccountName} onChange={e=>setWithdrawAccountName(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white text-sm mb-4" placeholder="e.g. Abebe Kebede" />

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Account / Phone Number</label>
                <input type="text" value={withdrawAccountNumber} onChange={e=>setWithdrawAccountNumber(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-6" placeholder="e.g. 1000123456789 or 0911..." />
              </>
            )}

            <button onClick={() => {
               if(tab === 'DEPOSIT') {
                 if (!txRef) return alert("Transaction Ref is required!");
                 if (onDeposit) onDeposit(Number(amount), method, txRef, screenshot);
               } else {
                 if (!withdrawAccountName || !withdrawAccountNumber) return alert("Both Account Name and Number are required!");
                 if (onWithdraw) onWithdraw(Number(amount), method, `${withdrawAccountName} - ${withdrawAccountNumber}`);
               }
               setAmount(''); setTxRef(''); setScreenshot(undefined); setWithdrawAccountName(''); setWithdrawAccountNumber('');
               if (onClose) onClose();
            }} className={`w-full py-4 rounded-xl font-black uppercase tracking-wider ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'bg-[#1E293B] text-white border border-[#2A374E]'}`}>
               Submit {tab} Request
            </button>
         </div>
      </div>
    </div>
  );
}