import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

interface WalletDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  balance: number;
  onDeposit: (amount: number, methodId: string, ref: string, screenshotBase64?: string) => void;
  onWithdraw: (amount: number, methodId: string, accountDetails: string) => void;
}

export const WalletDrawer: React.FC<WalletDrawerProps> = ({ isOpen, onClose, balance, onDeposit, onWithdraw }) => {
  const [tab, setTab] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  
  const [paymentAccounts, setPaymentAccounts] = useState<any[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<any>(null);
  const [screenshotBase64, setScreenshotBase64] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      fetch('https://hagere-bingo-server.onrender.com/api/payment-methods')
        .then(res => res.json())
        .then(data => setPaymentAccounts(data.accounts || []))
        .catch(err => console.error("Error fetching methods:", err));
    }
  }, [isOpen]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setScreenshotBase64(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMethod) return alert('Please select a method');
    if (Number(amount) <= 0) return alert('Enter a valid amount');

    if (tab === 'DEPOSIT') {
      if (!reference && !screenshotBase64) return alert('Please provide a transaction reference or a screenshot');
      onDeposit(Number(amount), selectedMethod.id, reference, screenshotBase64);
    } else {
      if (!reference) return alert('Please provide your account details to receive funds');
      onWithdraw(Number(amount), selectedMethod.id, reference);
    }
    
    setAmount('');
    setReference('');
    setScreenshotBase64('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 flex justify-center items-end z-50">
      <div className="bg-[#101622] w-full max-w-md rounded-t-2xl p-5 border-t border-[#1E293B]">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-amber-400 font-bold">Cashier & Wallet</h2>
          <button onClick={onClose}><X className="text-gray-400 hover:text-white" /></button>
        </div>
        
        <p className="text-emerald-400 font-mono font-black mb-4 bg-emerald-500/10 p-3 rounded-lg border border-emerald-500/20 text-center">
          Available Balance: {balance.toFixed(2)} ETB
        </p>
        
        <div className="flex space-x-2 mb-4 bg-[#141C2B] p-1 rounded-lg">
          <button onClick={() => setTab('DEPOSIT')} className={`flex-1 py-2 text-xs font-bold rounded-md transition ${tab === 'DEPOSIT' ? 'bg-emerald-500 text-black' : 'text-gray-400 hover:text-white'}`}>DEPOSIT</button>
          <button onClick={() => setTab('WITHDRAW')} className={`flex-1 py-2 text-xs font-bold rounded-md transition ${tab === 'WITHDRAW' ? 'bg-amber-500 text-black' : 'text-gray-400 hover:text-white'}`}>WITHDRAW</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="txAmount" className="text-gray-400 text-xs font-bold block mb-1">Amount (ETB)</label>
            <input 
              id="txAmount"
              name="txAmount"
              type="number" 
              value={amount} 
              onChange={e => setAmount(e.target.value)} 
              className="w-full bg-[#141C2B] border border-[#1E293B] p-2.5 rounded-lg text-white text-sm font-mono" 
              required 
            />
          </div>

          <div>
            <label htmlFor="txMethod" className="text-gray-400 text-xs font-bold block mb-1">Select {tab === 'DEPOSIT' ? 'Deposit' : 'Withdrawal'} Method</label>
            <select 
              id="txMethod"
              name="txMethod"
              className="w-full bg-[#141C2B] border border-[#1E293B] p-2.5 rounded-lg text-white text-sm"
              onChange={(e) => {
                const method = paymentAccounts.find(a => a.id === e.target.value);
                setSelectedMethod(method);
              }}
              required
            >
              <option value="">-- Choose Account --</option>
              {paymentAccounts.filter(a => a.type === tab).map(acc => (
                <option key={acc.id} value={acc.id}>{acc.provider} - {acc.accountNumber}</option>
              ))}
            </select>
            
            {selectedMethod && (
              <div className="mt-2 p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-xs text-blue-300 space-y-1">
                <p><strong>Instructions:</strong> {selectedMethod.instructions}</p>
                <p className="text-gray-400">Account Name: <span className="text-white">{selectedMethod.accountName}</span></p>
              </div>
            )}
          </div>

          {tab === 'DEPOSIT' && (
            <>
              <div>
                <label htmlFor="txReference" className="text-gray-400 text-xs font-bold block mb-1">Transaction Ref / ID (Optional if sending screenshot)</label>
                <input 
                  id="txReference"
                  name="txReference"
                  type="text" 
                  placeholder="e.g. FT12345678" 
                  value={reference} 
                  onChange={e => setReference(e.target.value)} 
                  className="w-full bg-[#141C2B] border border-[#1E293B] p-2.5 rounded-lg text-white text-sm font-mono" 
                />
              </div>
              <div>
                <label htmlFor="txReceipt" className="text-gray-400 text-xs font-bold block mb-1">Upload Receipt Screenshot</label>
                <input 
                  id="txReceipt"
                  name="txReceipt"
                  type="file" 
                  accept="image/*" 
                  onChange={handleImageUpload}
                  className="w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-500 file:text-black hover:file:bg-amber-600 transition"
                />
              </div>
            </>
          )}

          {tab === 'WITHDRAW' && (
            <div>
              <label htmlFor="txAccountDetails" className="text-gray-400 text-xs font-bold block mb-1">Your Account Details (Phone/Account No)</label>
              <input 
                id="txAccountDetails"
                name="txAccountDetails"
                type="text" 
                placeholder="Where should we send your funds?" 
                value={reference} 
                onChange={e => setReference(e.target.value)} 
                className="w-full bg-[#141C2B] border border-[#1E293B] p-2.5 rounded-lg text-white text-sm font-mono" 
                required 
              />
            </div>
          )}

          <button type="submit" className="w-full py-3 bg-blue-600 hover:bg-blue-700 font-bold rounded-lg text-white mt-2 transition">
            Submit {tab === 'DEPOSIT' ? 'Deposit' : 'Withdrawal'} Request
          </button>
        </form>
      </div>
    </div>
  );
}