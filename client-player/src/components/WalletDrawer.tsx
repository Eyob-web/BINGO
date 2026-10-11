import React, { useState, useEffect } from 'react';
import { X, Wallet, ArrowDownCircle, ArrowUpCircle, History, AlertCircle, CheckCircle2 } from 'lucide-react';

interface PaymentMethod {
  id: string;
  name: string;
  account_name: string;
  account_number: string;
  min_deposit: number;
  max_deposit: number;
  is_active: boolean;
}

interface Transaction {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAWAL';
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  payment_method?: string;
}

interface WalletDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  balance: number;
  onDeposit: (amount: number, methodId: string, transactionId: string) => Promise<void> | void;
  onWithdraw: (amount: number, methodId: string, accountDetails: string) => Promise<void> | void;
}

export const WalletDrawer: React.FC<WalletDrawerProps> = ({
  isOpen,
  onClose,
  balance,
  onDeposit,
  onWithdraw,
}) => {
  const [tab, setTab] = useState<'DEPOSIT' | 'WITHDRAW' | 'HISTORY'>('DEPOSIT');
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);

  // Form states
  const [selectedMethod, setSelectedMethod] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [accountDetails, setAccountDetails] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fetch real payment methods configured in admin
  useEffect(() => {
    if (!isOpen) return;
    const fetchMethods = async () => {
      try {
        const res = await fetch(`http://${window.location.hostname}:4000/api/payment-methods`);
        if (res.ok) {
          const data = await res.json();
          const active = data.filter((m: PaymentMethod) => m.is_active);
          setPaymentMethods(active);
          if (active.length > 0 && !selectedMethod) {
            setSelectedMethod(active[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load payment methods:', err);
      }
    };
    fetchMethods();
  }, [isOpen, selectedMethod]);

  // Fetch real transaction history
  useEffect(() => {
    if (!isOpen || tab !== 'HISTORY') return;
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const res = await fetch(`http://${window.location.hostname}:4000/api/wallet/transactions`);
        if (res.ok) {
          const data = await res.json();
          setTransactions(data || []);
        }
      } catch (err) {
        console.error('Failed to load transaction history:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const currentMethodObj = paymentMethods.find((m) => m.id === selectedMethod);

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const num = parseFloat(amount);
    if (!num || num <= 0 || !selectedMethod || !transactionRef.trim()) {
      setStatusMessage({ type: 'error', text: 'Please complete all required fields.' });
      return;
    }

    try {
      setLoading(true);
      await onDeposit(num, selectedMethod, transactionRef.trim());
      setStatusMessage({ type: 'success', text: 'Deposit request submitted for review.' });
      setAmount('');
      setTransactionRef('');
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Deposit failed.' });
    } finally {
      setLoading(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const num = parseFloat(amount);
    if (!num || num <= 0 || !selectedMethod || !accountDetails.trim()) {
      setStatusMessage({ type: 'error', text: 'Please complete all required fields.' });
      return;
    }
    if (num > balance) {
      setStatusMessage({ type: 'error', text: 'Insufficient balance.' });
      return;
    }

    try {
      setLoading(true);
      await onWithdraw(num, selectedMethod, accountDetails.trim());
      setStatusMessage({ type: 'success', text: 'Withdrawal request submitted for review.' });
      setAmount('');
      setAccountDetails('');
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Withdrawal failed.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#121824] border border-[#1E293B] rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col overflow-hidden text-white shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-[#1E293B] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-black">WALLET</h2>
              <span className="text-[10px] text-gray-400">Authoritative Balance</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#1E293B] flex items-center justify-center text-gray-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Real Balance Section */}
        <div className="p-4 pb-2">
          <div className="p-4 rounded-2xl bg-[#0E131C] border border-[#1E293B] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                Total Balance
              </span>
              <div className="text-2xl font-black font-mono text-emerald-400">
                {balance.toFixed(2)} <span className="text-xs text-gray-400">ETB</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex px-4 pt-2 border-b border-[#1E293B] space-x-4 text-xs font-bold">
          <button
            onClick={() => { setTab('DEPOSIT'); setStatusMessage(null); }}
            className={`pb-2.5 flex items-center space-x-1.5 transition-colors border-b-2 ${
              tab === 'DEPOSIT' ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <ArrowDownCircle className="w-3.5 h-3.5" />
            <span>Deposit</span>
          </button>
          <button
            onClick={() => { setTab('WITHDRAW'); setStatusMessage(null); }}
            className={`pb-2.5 flex items-center space-x-1.5 transition-colors border-b-2 ${
              tab === 'WITHDRAW' ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            <span>Withdraw</span>
          </button>
          <button
            onClick={() => { setTab('HISTORY'); setStatusMessage(null); }}
            className={`pb-2.5 flex items-center space-x-1.5 transition-colors border-b-2 ${
              tab === 'HISTORY' ? 'border-amber-500 text-amber-400' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {statusMessage && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center space-x-2 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                  : 'bg-red-500/10 border border-red-500/30 text-red-400'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* DEPOSIT FORM */}
          {tab === 'DEPOSIT' && (
            <form onSubmit={handleDepositSubmit} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-gray-400 block mb-1">Payment Method</label>
                <select
                  value={selectedMethod}
                  onChange={(e) => setSelectedMethod(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {paymentMethods.length === 0 && <option value="">No active methods available</option>}
                  {paymentMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {currentMethodObj && (
                <div className="p-3 rounded-xl bg-[#182132] border border-[#2A374E] text-[11px] space-y-1">
                  <div className="text-gray-400">
                    Account Name: <span className="text-white font-bold">{currentMethodObj.account_name}</span>
                  </div>
                  <div className="text-gray-400">
                    Account / Till Number:{' '}
                    <span className="text-amber-400 font-bold font-mono">{currentMethodObj.account_number}</span>
                  </div>
                  <div className="text-[10px] text-gray-500">
                    Limits: {currentMethodObj.min_deposit} - {currentMethodObj.max_deposit} ETB
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-gray-400 block mb-1">Amount (ETB)</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="w-full p-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 block mb-1">Transaction Ref / SMS ID</label>
                <input
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="e.g. TX123456"
                  className="w-full p-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={loading || paymentMethods.length === 0}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-amber-500/20"
              >
                {loading ? 'Submitting...' : 'Submit Deposit'}
              </button>
            </form>
          )}

          {/* WITHDRAW FORM */}
          {tab === 'WITHDRAW' && (
            <form onSubmit={handleWithdrawSubmit} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-gray-400 block mb-1">Withdraw Via</label>
                <select
                  value={selectedMethod}
                  onChange={(e) => setSelectedMethod(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {paymentMethods.length === 0 && <option value="">No active methods available</option>}
                  {paymentMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 block mb-1">Amount (ETB)</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="w-full p-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-400 block mb-1">
                  Recipient Account Details (Phone / Account)
                </label>
                <input
                  type="text"
                  required
                  value={accountDetails}
                  onChange={(e) => setAccountDetails(e.target.value)}
                  placeholder="Enter your phone or account number"
                  className="w-full p-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={loading || paymentMethods.length === 0}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/20"
              >
                {loading ? 'Submitting...' : 'Submit Withdrawal'}
              </button>
            </form>
          )}

          {/* HISTORY VIEW */}
          {tab === 'HISTORY' && (
            <div className="space-y-2">
              {transactions.length === 0 && !loading && (
                <div className="py-8 text-center text-xs text-gray-500">No transactions recorded yet.</div>
              )}
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-[#182132] border border-[#222E44] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-white">{tx.type}</div>
                    <div className="text-[10px] text-gray-400">
                      {new Date(tx.created_at).toLocaleDateString()} {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono font-bold ${tx.type === 'DEPOSIT' ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {tx.type === 'DEPOSIT' ? '+' : '-'}{tx.amount.toFixed(2)} ETB
                    </div>
                    <span
                      className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        tx.status === 'APPROVED'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : tx.status === 'REJECTED'
                          ? 'bg-red-500/10 text-red-400'
                          : 'bg-amber-500/10 text-amber-400'
                      }`}
                    >
                      {tx.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
const API_BASE =
typeof window !== 'undefined' && window.location.hostname === 'localhost'
  ? 'http://localhost:4000'
  : (import.meta.env.VITE_API_URL || 'https://hagere-bingo-server.onrender.com');