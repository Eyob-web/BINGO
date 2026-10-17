import { useState, useEffect } from 'react';
import { X, Upload } from 'lucide-react';

export const WalletDrawer = ({ isOpen, onClose, onDeposit, onWithdraw, initialTab = 'DEPOSIT', paymentMethods = [] }: any) => {
  const [tab, setTab] = useState<'DEPOSIT' | 'WITHDRAW'>(initialTab);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('');
  
  const [txRef, setTxRef] = useState('');
  const [screenshot, setScreenshot] = useState<string | undefined>(undefined);

  // Split Withdraw State
  const [withdrawAccountName, setWithdrawAccountName] = useState('');
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState('');

  // FIX 1: Safely extract payment methods to prevent the black screen crash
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
  }, [isOpen, initialTab, paymentMethods]);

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
    // FIX 2: Used "fixed" to ensure it stays on screen, and "items-center justify-center" to float it in the middle
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in p-4">
      
      {/* Changed to rounded-3xl for a floating modal look */}
      <div className="w-full max-w-md bg-[#121824] rounded-3xl border border-[#1E293B] p-6 max-h-[85vh] overflow-y-auto shadow-2xl">
         <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-white">Cashier</h2>
            <button onClick={onClose} className="p-2 bg-[#182132] rounded-full text-gray-400 hover:text-white"><X className="w-5 h-5"/></button>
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
               {availableMethods.length > 0 ? (
                 availableMethods.map((m: any) => (
                   <option key={m.id || m.provider} value={m.provider}>{m.provider} - {m.accountName}</option>
                 ))
               ) : (
                 <option value="None">No methods available</option>
               )}
            </select>

            {tab === 'DEPOSIT' ? (
              <>
                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Transaction Ref (ID)</label>
                <input type="text" value={txRef} onChange={e=>setTxRef(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-4" placeholder="e.g. 7FT39K..." />

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Upload Proof (Screenshot)</label>
                <div className="relative w-full bg-[#0A0D14] border border-dashed border-[#1E293B] rounded-xl p-6 flex flex-col items-center justify-center mb-6 overflow-hidden">
                  <Upload className="w-6 h-6 text-gray-500 mb-2" />
                  <span className="text-xs font-bold text-gray-500">{screenshot ? "Image Selected - Ready to Submit" : "Tap here to upload receipt"}</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" />
                </div>
              </>
            ) : (
              <>
                {/* FIX 3: The Split Withdraw Fields */}
                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Account Holder Name</label>
                <input type="text" value={withdrawAccountName} onChange={e=>setWithdrawAccountName(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white text-sm mb-4" placeholder="e.g. Abebe Kebede" />

                <label className="text-xs text-gray-400 uppercase font-bold mb-2 block">Account / Phone Number</label>
                <input type="text" value={withdrawAccountNumber} onChange={e=>setWithdrawAccountNumber(e.target.value)} className="w-full bg-[#0A0D14] border border-[#1E293B] rounded-xl p-4 text-white font-mono text-sm mb-6" placeholder="e.g. 1000123456789 or 0911..." />
              </>
            )}

            <button onClick={() => {
               if(tab === 'DEPOSIT') {
                 if (!txRef) return alert("Transaction Ref is required!");
                 onDeposit(Number(amount), method, txRef, screenshot);
               } else {
                 if (!withdrawAccountName || !withdrawAccountNumber) return alert("Both Account Name and Number are required!");
                 // Combine details neatly for the admin cashier tab
                 const formattedDetails = `${withdrawAccountName} - ${withdrawAccountNumber}`;
                 onWithdraw(Number(amount), method, formattedDetails);
               }
               
               setAmount('');
               setTxRef('');
               setScreenshot(undefined);
               setWithdrawAccountName('');
               setWithdrawAccountNumber('');
               onClose();
            }} className={`w-full py-4 rounded-xl font-black uppercase tracking-wider ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'bg-[#1E293B] text-white border border-[#2A374E]'}`}>
               Submit {tab} Request
            </button>
         </div>
      </div>
    </div>
  );
}