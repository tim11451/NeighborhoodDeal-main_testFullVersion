CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'consumer' CHECK (role IN ('consumer', 'organizer')),
  phone TEXT NOT NULL DEFAULT '',
  avatar TEXT,
  address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS `groups` (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organizer_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  pickup_address TEXT NOT NULL DEFAULT '',
  deadline TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'ENDED')),
  result_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (result_status IN ('PENDING', 'SUCCESS', 'FAILED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_groups_organizer ON `groups` (organizer_id);
CREATE INDEX IF NOT EXISTS idx_groups_status ON `groups` (status);
CREATE INDEX IF NOT EXISTS idx_groups_category ON `groups` (category);

CREATE TABLE IF NOT EXISTS group_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  image_url TEXT,
  specification TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  total_stock INTEGER NOT NULL DEFAULT 0 CHECK (total_stock >= 0),
  min_quantity INTEGER NOT NULL DEFAULT 1 CHECK (min_quantity >= 1),
  result_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (result_status IN ('PENDING', 'SUCCESS', 'FAILED')),
  delisted INTEGER NOT NULL DEFAULT 0 CHECK (delisted IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_items_group ON group_items (group_id);

CREATE TABLE IF NOT EXISTS cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  group_item_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE (user_id, group_item_id)
);

CREATE INDEX IF NOT EXISTS idx_cart_user ON cart_items (user_id);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  group_id INTEGER NOT NULL,
  total_amount NUMERIC NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  refund_amount NUMERIC NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN ('PENDING_PAYMENT', 'PAID', 'READY', 'COMPLETED', 'CANCELLED', 'REFUNDED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_group ON orders (group_id);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  group_item_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  price NUMERIC NOT NULL CHECK (price >= 0),
  name TEXT NOT NULL DEFAULT '',
  specification TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  refunded INTEGER NOT NULL DEFAULT 0 CHECK (refunded IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_oitems_order ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_oitems_item ON order_items (group_item_id);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER,
  recipient_id INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'CHAT' CHECK (type IN ('CHAT', 'ORDER')),
  order_id INTEGER,
  group_id INTEGER,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages (recipient_id, is_read);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages (sender_id);