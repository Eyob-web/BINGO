// client-player/src/components/WalletDrawer.tsx
import { useState, useEffect } from 'react';
import { 
  X, 
  Wallet, 
  ArrowDownLeft, 
  ArrowUpRight, 
  Copy, 
  Check, 
  Building, 
  AlertCircle,
  Clock
} from 'lucide-react';

const API_BASE =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:4000'
    : 'https://hagere-bingo-server.onrender.com';

interface PaymentAccount {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  provider: string;
  accountNumber: string;
  accountName: string;
  instructions?: string;
  isActive: boolean;
}

interface WalletDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  balance: number;
  user?: { id: number; username?: string };
  onRefreshBalance?: () => void;
}

export function WalletDrawer({ isOpen, onClose, balance, user, onRefreshBalance }: WalletDrawerProps) {
  const [activeTab, setActiveTab] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Deposit Form
  const [depositAmount, setDepositAmount] = useState('');
  const [selectedDepositMethod, setSelectedDepositMethod] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [depositSubmitting, setDepositSubmitting] = useState(false);
  const [depositSuccess, setDepositSuccess] = useState(false);

  // Withdraw Form
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [selectedWithdrawMethod, setSelectedWithdrawMethod] = useState('');
  const [accountDetails, setAccountDetails] = useState('');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      fetch(`${API_BASE}/api/payment-methods`)
        .then((res) => res.json())
        .then((data) => {
          if (data.accounts) {
            setPaymentAccounts(data.accounts);
            const dep = data.accounts.find((a: PaymentAccount) => a.type === 'DEPOSIT');
            if (dep) setSelectedDepositMethod(dep.provider);
            const wth = data.accounts.find((a: PaymentAccount) => a.type === 'WITHDRAW');
            if (wth) setSelectedWithdrawMethod(wth.provider);
          }
        })
        .catch((err) => console.error('Failed to load payment accounts:', err))
        .finally(() => setLoading(false));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const depositAccounts = paymentAccounts.filter((a) => a.type === 'DEPOSIT');
  const withdrawAccounts = paymentAccounts.filter((a) => a.type === 'WITHDRAW');

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositAmount || !transactionRef) return;

    setDepositSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/wallet/deposit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user?.id || 9999,
          username: user?.username || 'Player',
          amount: Number(depositAmount),
          paymentMethod: selectedDepositMethod,
          transactionRef: transactionRef,
        }),
      });

      if (res.ok) {
        setDepositSuccess(true);
        setDepositAmount('');
        setTransactionRef('');
        setTimeout(() => setDepositSuccess(false), 5000);
      }
    } catch (err) {
      console.error('Failed to submit deposit claim:', err);
    } finally {
      setDepositSubmitting(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawAmount || !accountDetails) return;
    if (Number(withdrawAmount) > balance) {
      alert('Withdrawal amount cannot exceed your current balance.');
      return;
    }

    setWithdrawSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/wallet/withdraw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user?.id || 9999,
          username: user?.username || 'Player',
          amount: Number(withdrawAmount),
          paymentMethod: selectedWithdrawMethod,
          accountDetails: accountDetails,
        }),
      });

      if (res.ok) {
        setWithdrawSuccess(true);
        setWithdrawAmount('');
        setAccountDetails('');
        setTimeout(() => setWithdrawSuccess(false), 5000);
        if (onRefreshBalance) onRefreshBalance();
      }
    } catch (err) {
      console.error('Failed to submit withdrawal request:', err);
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex justify-end animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#0F141F] border-l border-[#1E293B] flex flex-col h-full shadow-2xl">
        {/* DRAWER HEADER */}
        <div className="p-4 bg-[#121824] border-b border-[#1E293B] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">GAME WALLET</h2>
              <p className="text-[10px] text-gray-400 font-mono">Available: {Number(balance).toFixed(2)} ETB</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#1E293B] hover:bg-[#2A374E] text-gray-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* TABS */}
        <div className="grid grid-cols-2 bg-[#0E131C] border-b border-[#1E293B] p-1.5 gap-1.5">
          <button
            onClick={() => setActiveTab('DEPOSIT')}
            className={`py-2 rounded-xl text-xs font-black flex items-center justify-center space-x-1.5 transition ${
              activeTab === 'DEPOSIT'
                ? 'bg-emerald-500 text-black shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Deposit</span>
          </button>
          <button
            onClick={() => setActiveTab('WITHDRAW')}
            className={`py-2 rounded-xl text-xs font-black flex items-center justify-center space-x-1.5 transition ${
              activeTab === 'WITHDRAW'
                ? 'bg-amber-500 text-black shadow-md'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Withdraw</span>
          </button>
        </div>

        {/* DRAWER BODY */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* DEPOSIT TAB */}
          {activeTab === 'DEPOSIT' && (
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                  1. Send Money to Official Account
                </span>
                {loading ? (
                  <p className="text-gray-500 py-3 text-center">Loading payment options...</p>
                ) : (
                  <div className="space-y-2">
                    {depositAccounts.map((account) => (
                      <div
                        key={account.id}
                        className="p-3 bg-[#121824] border border-[#1E293B] rounded-xl flex items-center justify-between"
                      >
                        <div>
                          <p className="font-bold text-white flex items-center space-x-1.5">
                            <Building className="w-3.5 h-3.5 text-amber-500" />
                            <span>{account.provider}</span>
                          </p>
                          <p className="font-mono text-emerald-400 font-bold mt-0.5 text-sm">
                            {account.accountNumber}
                          </p>
                          {account.accountName && (
                            <p className="text-[10px] text-gray-400 mt-0.5">{account.accountName}</p>
                          )}
                        </div>
                        <button
                          onClick={() => handleCopy(account.accountNumber, account.id)}
                          className="px-2.5 py-1.5 bg-[#1E293B] hover:bg-[#2A374E] text-gray-300 rounded-lg flex items-center space-x-1 font-bold transition active:scale-95"
                        >
                          {copiedId === account.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-[10px] text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span className="text-[10px]">Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {depositSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center space-x-2 text-emerald-400">
                  <Clock className="w-4 h-4 shrink-0" />
                  <p className="text-[11px]">Deposit submitted! Admin will verify and credit your balance shortly.</p>
                </div>
              )}

              {/* Deposit Confirmation Form */}
              <form onSubmit={handleDepositSubmit} className="space-y-3 pt-2 border-t border-[#1E293B]">
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                  2. Confirm Your Transfer
                </span>

                <div>
                  <label className="text-gray-400 font-bold block mb-1 text-[11px]">Payment Method Used</label>
                  <select
                    value={selectedDepositMethod}
                    onChange={(e) => setSelectedDepositMethod(e.target.value)}
                    className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                  >
                    {depositAccounts.map((a) => (
                      <option key={a.id} value={a.provider}>
                        {a.provider} ({a.accountNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-gray-400 font-bold block mb-1 text-[11px]">Amount Sent (ETB)</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 50"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="text-gray-400 font-bold block mb-1 text-[11px]">Transaction Reference / Receipt ID</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. FT26081928"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>

                <button
                  type="submit"
                  disabled={depositSubmitting}
                  className="w-full py-2.5 rounded-xl font-bold bg-emerald-500 hover:bg-emerald-600 text-black transition active:scale-95 shadow-lg shadow-emerald-500/20"
                >
                  {depositSubmitting ? 'Submitting...' : 'Submit Deposit for Verification'}
                </button>
              </form>
            </div>
          )}

          {/* WITHDRAW TAB */}
          {activeTab === 'WITHDRAW' && (
            <div className="space-y-4">
              {withdrawSuccess && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center space-x-2 text-amber-400">
                  <Clock className="w-4 h-4 shrink-0" />
                  <p className="text-[11px]">Withdrawal requested! Payout will be sent by admin.</p>
                </div>
              )}

              <form onSubmit={handleWithdrawSubmit} className="space-y-3">
                <div>
                  <label className="text-gray-400 font-bold block mb-1 text-[11px]">Payout Method</label>
                  <select
                    value={selectedWithdrawMethod}
                    onChange={(e) => setSelectedWithdrawMethod(e.target.value)}
                    className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white"
                  >
                    {withdrawAccounts.map((a) => (
                      <option key={a.id} value={a.provider}>
                        {a.provider}
                      </option>
                    ))}
                    {withdrawAccounts.length === 0 && (
                      <>
                        <option value="Telebirr">Telebirr</option>
                        <option value="CBE Birr">CBE Birr</option>
                        <option value="Commercial Bank of Ethiopia">CBE Account</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-gray-400 font-bold block mb-1 text-[11px]">Amount to Withdraw (ETB)</label>
                  <input
                    type="number"
                    required
                    max={balance}
                    placeholder={`Max: ${balance.toFixed(2)}`}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="text-gray-400 font-bold block mb-1 text-[11px]">Your Phone Number / Bank Account</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 0911223344 or 100012345678"
                    value={accountDetails}
                    onChange={(e) => setAccountDetails(e.target.value)}
                    className="w-full bg-[#0E131C] border border-[#222E44] rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>

                <div className="p-3 bg-[#121824] rounded-xl border border-[#1E293B] flex items-center space-x-2 text-gray-400 text-[10px]">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Withdrawals are processed directly by our cashier to your mobile wallet or bank account.</span>
                </div>

                <button
                  type="submit"
                  disabled={withdrawSubmitting || balance <= 0}
                  className="w-full py-2.5 rounded-xl font-bold bg-amber-500 hover:bg-amber-600 text-black transition active:scale-95 shadow-lg shadow-amber-500/20 disabled:opacity-50"
                >
                  {withdrawSubmitting ? 'Requesting...' : 'Request Cashout'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}