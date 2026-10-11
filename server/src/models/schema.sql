-- server/src/models/schema.sql

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id BIGINT PRIMARY KEY,              -- Telegram User ID
    username VARCHAR(64),
    first_name VARCHAR(64) NOT NULL,
    balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
    locked_balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00 CHECK (locked_balance >= 0),
    is_banned BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Manually configured payment instructions (no payment-provider API)
CREATE TABLE IF NOT EXISTS payment_methods (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    account_type VARCHAR(16) NOT NULL CHECK (account_type IN ('wallet', 'bank')),
    account_number VARCHAR(128) NOT NULL,
    account_holder VARCHAR(128) NOT NULL,
    min_amount DECIMAL(12, 2) NOT NULL DEFAULT 20 CHECK (min_amount > 0),
    max_amount DECIMAL(12, 2) NOT NULL DEFAULT 50000 CHECK (max_amount >= min_amount),
    deposit_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    withdraw_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    instructions TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. User Payment Profiles (Saved for quick withdrawals)
CREATE TABLE IF NOT EXISTS user_payment_profiles (
    id SERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    payment_method VARCHAR(32) NOT NULL, -- 'telebirr', 'cbe_birr', 'mpesa'
    account_number VARCHAR(64) NOT NULL,
    account_name VARCHAR(128) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Deposits Table
CREATE TABLE IF NOT EXISTS deposits (
    id SERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(32) NOT NULL,
    transaction_ref VARCHAR(128) UNIQUE, -- Prevents duplicate reference reuse when supplied
    screenshot_url TEXT, -- Optional data URL or deployment-managed receipt URL
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'APPROVED', 'REJECTED'
    reviewed_by BIGINT,
    rejection_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE
);

-- Compatibility for databases created before screenshot-only/reference-only deposits were supported.
ALTER TABLE deposits ALTER COLUMN transaction_ref DROP NOT NULL;
ALTER TABLE deposits ALTER COLUMN screenshot_url DROP NOT NULL;

-- 5. Withdrawals Table
CREATE TABLE IF NOT EXISTS withdrawals (
    id SERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(32) NOT NULL,
    account_number VARCHAR(64) NOT NULL,
    account_name VARCHAR(128) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'PROCESSED', 'REJECTED'
    payout_ref VARCHAR(128),
    reviewed_by BIGINT,
    rejection_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE
);

-- 6. Immutable Balance Audit Ledger
CREATE TABLE IF NOT EXISTS balance_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    change_amount DECIMAL(12, 2) NOT NULL,
    balance_before DECIMAL(12, 2) NOT NULL,
    balance_after DECIMAL(12, 2) NOT NULL,
    reason VARCHAR(50) NOT NULL, -- 'DEPOSIT', 'WITHDRAW_LOCK', 'WITHDRAW_REJECT', 'BINGO_ENTRY', 'BINGO_WIN', 'ADMIN_ADJUST'
    reference_id INT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Game Rounds History
CREATE TABLE IF NOT EXISTS game_rounds (
    id SERIAL PRIMARY KEY,
    stake_amount DECIMAL(12, 2) NOT NULL,
    total_cards_sold INT NOT NULL,
    total_gross DECIMAL(12, 2) NOT NULL,
    rake_amount DECIMAL(12, 2) NOT NULL,
    net_prize_pool DECIMAL(12, 2) NOT NULL,
    drawn_numbers INT[] NOT NULL,
    winning_pattern VARCHAR(32) NOT NULL,
    winners JSONB NOT NULL, -- Array of { userId, cardId, payout }
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Whitelisted Admins
CREATE TABLE IF NOT EXISTS admins (
    id SERIAL PRIMARY KEY,
    telegram_id BIGINT UNIQUE NOT NULL,
    name VARCHAR(64) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'FINANCE', -- 'SUPER_ADMIN', 'FINANCE', 'SUPPORT'
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
