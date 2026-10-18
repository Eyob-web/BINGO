import { useState, useEffect } from 'react';

export const WalletDrawer = ({ isOpen, onClose, onDeposit, onWithdraw, initialTab = 'DEPOSIT', paymentMethods = [] }: any) => {
  const [tab, setTab] = useState<'DEPOSIT' | 'WITHDRAW'>(initialTab);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('');
  
  const [txRef, setTxRef] = useState('');
  const [screenshot, setScreenshot] = useState<string | undefined>(undefined);

  const [withdrawAccountName, setWithdrawAccountName] = useState('');
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState('');
  
  // New state for the 1-click Copy Button
  const [copied, setCopied] = useState(false);

  // Safely extract payment methods
  const safePaymentMethods = Array.isArray(paymentMethods) ? paymentMethods : (paymentMethods?.accounts || []);
  const availableMethods = safePaymentMethods.filter((m: any) => m && m.type === tab);

  useEffect(() => { 
    if (isOpen) { 
      setTab(initialTab); 
      setAmount(''); 
      setTxRef(''); 
      setScreenshot(undefined); 
      setWithdrawAccountName('');
      setWithdrawAccountNumber('');
      if (availableMethods.length > 0) setMethod(availableMethods[0].provider);
    } 
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab]); 

  // Auto-select the first method when switching tabs
  useEffect(() => {
    if (availableMethods.length > 0) {
      const exists = availableMethods.find((m: any) => String(m.provider) === method);
      if (!exists) setMethod(String(availableMethods[0].provider));
    } else {
      setMethod('');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, availableMethods]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setScreenshot(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  // 1-Click Copy Function
  const handleCopy = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  // Find the currently selected admin account details for Deposits
  const selectedMethodObj = availableMethods.find((m: any) => String(m.provider) === method);
  const adminAccountNumber = selectedMethodObj?.accountNumber || selectedMethodObj?.account || 'N/A';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in p-4">
      <div className="w-full max-w-md bg-[#121824] rounded-3xl border border-[#1E293B] p-6 max-h-[85vh] overflow-y-auto shadow-2xl">
         <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-white">Cashier</h2>
            <button onClick={onClose} className="p-2 bg-[#182132] rounded-full text-gray-400 hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
         </div>
         
         <div className="flex bg-[#0A0D14] p-1 rounded-xl mb-6 border border-[#1E293B]">
            <button onClick={() => setTab('DEPOSIT')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase transition-colors ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'text-gray-400'}`}>Deposit</button>
            <button onClick={() => setTab('WITHDRAW')} className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase transition-colors ${tab === 'WITHDRAW' ? 'bg-[#1E293B] text-white' : 'text-gray-400'}`}>Withdraw</button>
         </div>

         <div>
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Amount (ETB)</label>
            <input type="number" value={amount} onChange={e=>setAmount(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-lg mb-4 outline-none focus:border-emerald-500" placeholder="0.00" />
            
            <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Payment Method</label>
            <select value={method} onChange={e=>setMethod(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white mb-4 outline-none focus:border-emerald-500">
               {availableMethods.length > 0 ? (
                 availableMethods.map((m: any, idx: number) => (
                   // FIX 3: Clean Dropdown. Now it ONLY shows the provider (e.g. "Telebirr"), never your admin account name!
                   <option key={idx} value={String(m.provider || '')}>{String(m.provider || 'Unknown')}</option>
                 ))
               ) : (
                 <option value="None">No methods available</option>
               )}
            </select>

            {tab === 'DEPOSIT' ? (
              <>
                {/* FIX 1 & 2: Deposit Instructions & 1-Click Copy Box */}
                {selectedMethodObj && (
                  <div className="mb-6">
                    <p className="text-[10.5px] text-blue-400 font-bold mb-2 bg-blue-500/10 p-2.5 rounded-lg border border-blue-500/20 leading-relaxed">
                      💡 Transfer the exact amount to the account below, then enter your Ref ID and upload the receipt to verify.
                    </p>
                    <div className="bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 relative flex flex-col justify-center">
                       <span className="text-[10px] text-gray-500 uppercase font-bold">Account Name: <span className="text-white ml-1">{selectedMethodObj.accountName || 'Admin'}</span></span>
                       <div className="mt-1 flex items-center justify-between">
                         <div>
                            <span className="text-[10px] text-gray-500 uppercase font-bold">Account Number:</span>
                            <p className="text-lg text-emerald-400 font-mono font-black tracking-wider">{adminAccountNumber}</p>
                         </div>
                         <button 
                           onClick={() => handleCopy(adminAccountNumber)} 
                           className="bg-[#1E293B] p-2.5 rounded-xl text-gray-300 hover:text-white hover:bg-gray-700 transition-colors flex items-center gap-2 active:scale-95"
                         >
                           {copied ? (
                             <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                           ) : (
                             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                           )}
                         </button>
                       </div>
                    </div>
                  </div>
                )}

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Transaction Ref (ID)</label>
                <input type="text" value={txRef} onChange={e=>setTxRef(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-4 outline-none focus:border-emerald-500" placeholder="e.g. 7FT39K..." />

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Upload Proof (Screenshot)</label>
                <div className="relative w-full bg-[#0A0D14] border border-dashed border-[#1E293B] rounded-xl p-6 flex flex-col items-center justify-center mb-6 overflow-hidden hover:bg-[#1E293B] transition-colors">
                  <svg className="w-8 h-8 text-gray-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                  <span className="text-xs font-bold text-gray-500">{screenshot ? "Image Selected - Ready to Submit" : "Tap here to upload receipt"}</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" />
                </div>
              </>
            ) : (
              <>
                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Your Account Name</label>
                <input type="text" value={withdrawAccountName} onChange={e=>setWithdrawAccountName(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white text-sm mb-4 outline-none focus:border-emerald-500" placeholder="e.g. Abebe Kebede" />

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Your Account / Phone Number</label>
                <input type="text" value={withdrawAccountNumber} onChange={e=>setWithdrawAccountNumber(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-6 outline-none focus:border-emerald-500" placeholder="e.g. 1000123456789 or 0911..." />
              </>
            )}

            <button onClick={() => {
               if(tab === 'DEPOSIT') {
                 if (!txRef) return alert("Transaction Ref is required!");
                 onDeposit(Number(amount), method, txRef, screenshot);
               } else {
                 if (!withdrawAccountName || !withdrawAccountNumber) return alert("Both Account Name and Number are required!");
                 const formattedDetails = `${withdrawAccountName} - ${withdrawAccountNumber}`;
                 onWithdraw(Number(amount), method, formattedDetails);
               }
               
               setAmount('');
               setTxRef('');
               setScreenshot(undefined);
               setWithdrawAccountName('');
               setWithdrawAccountNumber('');
               onClose();
            }} className={`w-full py-4 rounded-xl font-black uppercase tracking-wider transition-transform active:scale-95 ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black hover:bg-emerald-400' : 'bg-[#1E293B] text-white border border-[#2A374E] hover:bg-[#2A374E]'}`}>
               Submit {tab} Request
            </button>
         </div>
      </div>
    </div>
  );
}