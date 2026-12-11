CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(60) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'employee')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) UNIQUE NOT NULL,
  category VARCHAR(30) NOT NULL CHECK (category IN ('seblak', 'topping', 'drink', 'snack')),
  selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
  hpp_cost INTEGER NOT NULL CHECK (hpp_cost >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cash_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opened_by UUID NOT NULL REFERENCES users(id),
  opening_cash INTEGER NOT NULL CHECK (opening_cash >= 0),
  actual_cash INTEGER CHECK (actual_cash >= 0),
  actual_qris INTEGER CHECK (actual_qris >= 0),
  cash_discrepancy INTEGER,
  qris_discrepancy INTEGER,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS order_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cash_session_id UUID NOT NULL REFERENCES cash_sessions(id),
  created_by UUID NOT NULL REFERENCES users(id),
  customer_name VARCHAR(80),
  source VARCHAR(30) NOT NULL DEFAULT 'walk_in' CHECK (source IN ('walk_in', 'whatsapp', 'grabfood_manual')),
  status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
  payment_method VARCHAR(20) CHECK (payment_method IN ('cash', 'qris')),
  total_amount INTEGER NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS order_note_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_note_id UUID NOT NULL REFERENCES order_notes(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  spice_level VARCHAR(30),
  toppings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0)
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cash_session_id UUID NOT NULL REFERENCES cash_sessions(id),
  order_note_id UUID UNIQUE REFERENCES order_notes(id),
  type VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense')),
  payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('cash', 'qris')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  description VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_sessions_status_opened ON cash_sessions (status, opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_notes_session_status ON order_notes (cash_session_id, status);
CREATE INDEX IF NOT EXISTS idx_order_note_items_note ON order_note_items (order_note_id);
CREATE INDEX IF NOT EXISTS idx_transactions_session_type ON transactions (cash_session_id, type, created_at DESC);
