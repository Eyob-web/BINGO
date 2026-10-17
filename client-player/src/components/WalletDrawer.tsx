import { useState, useEffect } from 'react';

export const WalletDrawer = ({ isOpen, onClose, onDeposit, onWithdraw, initialTab = 'DEPOSIT', paymentMethods = [] }: any) => {
  const [tab, setTab] = useState<'DEPOSIT' | 'WITHDRAW'>(initialTab === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('');
  
  const [txRef, setTxRef] = useState('');
  const [screenshot, setScreenshot] = useState<string | undefined>(undefined);

  const [withdrawAccountName, setWithdrawAccountName] = useState('');
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState('');

  // 🛡️ LEVEL 10 PROTECTION: Extract data safely, no matter what the server sends
  let safePaymentMethods: any[] = [];
  try {
    if (Array.isArray(paymentMethods)) {
      safePaymentMethods = paymentMethods;
    } else if (paymentMethods && typeof paymentMethods === 'object' && Array.isArray(paymentMethods.accounts)) {
      safePaymentMethods = paymentMethods.accounts;
    }
  } catch (e) {
    safePaymentMethods = [];
  }

  // Only keep valid objects that match the current tab
  const availableMethods = safePaymentMethods.filter((m: any) => m && typeof m === 'object' && m.type === tab);

  useEffect(() => { 
    if (isOpen) { 
      setTab(initialTab === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT'); 
      setAmount(''); 
      setTxRef(''); 
      setScreenshot(undefined); 
      setWithdrawAccountName('');
      setWithdrawAccountNumber('');
      if (availableMethods.length > 0 && availableMethods[0].provider) {
        setMethod(String(availableMethods[0].provider));
      } else {
        setMethod('None');
      }
    } 
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab]); 

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setScreenshot(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-[#121824] rounded-t-3xl border-t border-[#1E293B] p-6 max-h-[90vh] overflow-y-auto">
         <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-white">Cashier</h2>
            <button onClick={onClose} className="p-2 bg-[#182132] rounded-full text-gray-400 hover:text-white transition-colors">
              {/* Native SVG Close Icon (Cannot crash) */}
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
         </div>
         
         <div className="flex bg-[#0A0D14] p-1 rounded-xl mb-6 border border-[#1E293B]">
            <button onClick={() => setTab('DEPOSIT')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase transition-colors ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'text-gray-400'}`}>Deposit</button>
            <button onClick={() => setTab('WITHDRAW')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase transition-colors ${tab === 'WITHDRAW' ? 'bg-[#1E293B] text-white' : 'text-gray-400'}`}>Withdraw</button>
         </div>

         <div>
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Amount (ETB)</label>
            <input type="number" value={amount} onChange={e=>setAmount(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-lg mb-4 outline-none focus:border-amber-500" placeholder="0.00" />
            
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Payment Method</label>
            <select value={method} onChange={e=>setMethod(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white mb-4 outline-none focus:border-amber-500">
               {availableMethods.length > 0 ? (
                 availableMethods.map((m: any, idx: number) => (
                   // Forced pure string rendering to prevent Object crashes
                   <option key={`method-${idx}`} value={String(m.provider || '')}>
                     {String(m.provider || 'Unknown')} - {String(m.accountName || 'Unknown')}
                   </option>
                 ))
               ) : (
                 <option value="None">No methods available</option>
               )}
            </select>

            {tab === 'DEPOSIT' ? (
              <>
                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Transaction Ref (ID)</label>
                <input type="text" value={txRef} onChange={e=>setTxRef(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-4 outline-none focus:border-amber-500" placeholder="e.g. 7FT39K..." />

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Upload Proof (Screenshot)</label>
                <div className="relative w-full bg-[#0A0D14] border border-dashed border-[#1E293B] rounded-xl p-6 flex flex-col items-center justify-center mb-6 overflow-hidden hover:bg-[#1E293B] transition-colors">
                  {/* Native SVG Upload Icon (Cannot crash) */}
                  <svg className="w-8 h-8 text-gray-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                  <span className="text-xs font-bold text-gray-400">{screenshot ? "Image Attached ✅" : "Tap here to upload receipt"}</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" />
                </div>
              </>
            ) : (
              <>
                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Account Holder Name</label>
                <input type="text" value={withdrawAccountName} onChange={e=>setWithdrawAccountName(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white text-sm mb-4 outline-none focus:border-amber-500" placeholder="e.g. Abebe Kebede" />

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Account / Phone Number</label>
                <input type="text" value={withdrawAccountNumber} onChange={e=>setWithdrawAccountNumber(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-6 outline-none focus:border-amber-500" placeholder="e.g. 1000123456789 or 0911..." />
              </>
            )}

            <button onClick={() => {
               if(tab === 'DEPOSIT') {
                 if (!txRef) return alert("Transaction Ref is required!");
                 if (onDeposit) onDeposit(Number(amount), method, txRef, screenshot);
               } else {
                 if (!withdrawAccountName || !withdrawAccountNumber) return alert("Both Account Name and Number are required!");
                 const formattedDetails = `${withdrawAccountName} - ${withdrawAccountNumber}`;
                 if (onWithdraw) onWithdraw(Number(amount), method, formattedDetails);
               }
               
               setAmount('');
               setTxRef('');
               setScreenshot(undefined);
               setWithdrawAccountName('');
               setWithdrawAccountNumber('');
               if (onClose) onClose();
            }} className={`w-full py-4 rounded-xl font-black uppercase tracking-wider transition-transform active:scale-95 ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black hover:bg-emerald-400' : 'bg-[#1E293B] text-white border border-[#2A374E] hover:bg-[#2A374E]'}`}>
               Submit {tab} Request
            </button>
         </div>
      </div>
    </div>
  );
}