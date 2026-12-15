const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dbFile = path.resolve(__dirname, '../..', process.env.DB_FILE || 'database/neighborhood_deals.db');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

const db = new Database(dbFile);
db.pragma('journal_mode = WAL');

const hasSchema = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
if (!hasSchema) {
  db.exec(fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8'));
}

// One-time migration: orders.status gained READY, COMPLETED and REFUNDED
const ordersTable = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'").get();
if (ordersTable && !ordersTable.sql.includes("'REFUNDED'")) {
  db.exec(`
    ALTER TABLE orders RENAME TO orders_old;
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      group_id INTEGER NOT NULL,
      total_amount NUMERIC NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
      status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN ('PENDING_PAYMENT', 'PAID', 'READY', 'COMPLETED', 'CANCELLED', 'REFUNDED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    INSERT INTO orders (id, user_id, group_id, total_amount, status, created_at)
      SELECT id, user_id, group_id, total_amount, status, created_at FROM orders_old;
    DROP TABLE orders_old;
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_group ON orders (group_id);
  `);
}

// One-time migrations: groups gained pickup_address, deadline and result_status; group_items gained specification and description
function hasColumn(table, column) {
  return db
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .some((row) => row.name === column);
}

if (!hasColumn('users', 'address')) {
  db.exec("ALTER TABLE users ADD COLUMN address TEXT NOT NULL DEFAULT ''");
}
if (!hasColumn('users', 'phone')) {
  db.exec("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
}
if (!hasColumn('users', 'avatar')) {
  db.exec('ALTER TABLE users ADD COLUMN avatar TEXT');
}
if (!hasColumn('users', 'status')) {
  db.exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED'))");
}
if (!hasColumn('users', 'updated_at')) {
  // SQLite cannot add a column with CURRENT_TIMESTAMP default, so backfill from created_at
  db.exec("ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
  db.exec('UPDATE users SET updated_at = created_at');
}
if (!hasColumn('groups', 'pickup_address')) {
  db.exec("ALTER TABLE `groups` ADD COLUMN pickup_address TEXT NOT NULL DEFAULT ''");
}
if (!hasColumn('groups', 'deadline')) {
  db.exec("ALTER TABLE `groups` ADD COLUMN deadline TEXT NOT NULL DEFAULT ''");
}
if (!hasColumn('groups', 'result_status')) {
  db.exec(
    "ALTER TABLE `groups` ADD COLUMN result_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (result_status IN ('PENDING', 'SUCCESS', 'FAILED'))"
  );
  // Groups closed before this column existed are settled from their item results
  db.exec(`
    UPDATE \`groups\` SET result_status = CASE
      WHEN EXISTS (SELECT 1 FROM group_items gi WHERE gi.group_id = \`groups\`.id AND gi.result_status = 'SUCCESS')
      THEN 'SUCCESS' ELSE 'FAILED' END
    WHERE status = 'CLOSED'
  `);
}

// One-time migration: groups.status gained ENDED, groups already closed past their deadline become ENDED
const groupsTable = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'groups'").get();
if (groupsTable && !groupsTable.sql.includes("'ENDED'")) {
  db.exec(`
    ALTER TABLE \`groups\` RENAME TO groups_old;
    CREATE TABLE \`groups\` (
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
    INSERT INTO \`groups\` (id, organizer_id, title, category, pickup_address, deadline, status, result_status, created_at)
      SELECT id, organizer_id, title, category, pickup_address, deadline,
        CASE WHEN status = 'CLOSED' AND deadline != ''
          AND datetime(replace(deadline, 'T', ' ')) <= datetime('now', 'localtime')
        THEN 'ENDED' ELSE status END,
        result_status, created_at
      FROM groups_old;
    DROP TABLE groups_old;
    CREATE INDEX IF NOT EXISTS idx_groups_organizer ON \`groups\` (organizer_id);
    CREATE INDEX IF NOT EXISTS idx_groups_status ON \`groups\` (status);
    CREATE INDEX IF NOT EXISTS idx_groups_category ON \`groups\` (category);
  `);
}
if (!hasColumn('group_items', 'specification')) {
  db.exec("ALTER TABLE group_items ADD COLUMN specification TEXT NOT NULL DEFAULT ''");
}
if (!hasColumn('group_items', 'description')) {
  db.exec("ALTER TABLE group_items ADD COLUMN description TEXT NOT NULL DEFAULT ''");
}
// Delisted items stay in the table so orders already placed for them still settle normally
if (!hasColumn('group_items', 'delisted')) {
  db.exec('ALTER TABLE group_items ADD COLUMN delisted INTEGER NOT NULL DEFAULT 0 CHECK (delisted IN (0, 1))');
}
// group_items.stock (remaining) became total_stock; remaining is now derived from orders,
// so the stored total is backfilled with the quantity orders had already reserved
if (!hasColumn('group_items', 'total_stock')) {
  db.exec(`
    ALTER TABLE group_items RENAME TO group_items_old;
    CREATE TABLE group_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      image_url TEXT,
      specification TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      price NUMERIC NOT NULL CHECK (price >= 0),
      total_stock INTEGER NOT NULL DEFAULT 0 CHECK (total_stock >= 0),
      min_quantity INTEGER NOT NULL DEFAULT 1 CHECK (min_quantity >= 1),
      result_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (result_status IN ('PENDING', 'SUCCESS', 'FAILED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    INSERT INTO group_items (id, group_id, name, image_url, specification, description, price, total_stock, min_quantity, result_status, created_at)
      SELECT id, group_id, name, image_url, specification, description, price,
        stock + COALESCE((SELECT SUM(oi.quantity) FROM order_items oi JOIN orders o ON o.id = oi.order_id
                          WHERE oi.group_item_id = group_items_old.id AND o.status != 'CANCELLED'), 0),
        min_quantity, result_status, created_at
      FROM group_items_old;
    DROP TABLE group_items_old;
    CREATE INDEX IF NOT EXISTS idx_items_group ON group_items (group_id);
  `);
}
// group_items.stock (remaining) is stored alongside total_stock; backfill it from the units orders still reserve
if (!hasColumn('group_items', 'stock')) {
  db.exec('ALTER TABLE group_items ADD COLUMN stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)');
  db.exec(`
    UPDATE group_items SET stock = MAX(0, total_stock - COALESCE(
      (SELECT SUM(oi.quantity) FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.group_item_id = group_items.id AND o.status != 'CANCELLED'), 0))
  `);
}
// order_items keeps a snapshot of the item, so orders survive later item edits or removal
if (!hasColumn('order_items', 'name')) {
  db.exec("ALTER TABLE order_items ADD COLUMN name TEXT NOT NULL DEFAULT ''");
  db.exec(`
    UPDATE order_items SET name = COALESCE(
      (SELECT gi.name FROM group_items gi WHERE gi.id = order_items.group_item_id), 'Removed item')
    WHERE name = ''
  `);
}
if (!hasColumn('order_items', 'specification')) {
  db.exec("ALTER TABLE order_items ADD COLUMN specification TEXT NOT NULL DEFAULT ''");
  db.exec(`
    UPDATE order_items SET specification = COALESCE(
      (SELECT gi.specification FROM group_items gi WHERE gi.id = order_items.group_item_id), '')
  `);
}
if (!hasColumn('order_items', 'image_url')) {
  db.exec('ALTER TABLE order_items ADD COLUMN image_url TEXT');
  db.exec(`
    UPDATE order_items SET image_url =
      (SELECT gi.image_url FROM group_items gi WHERE gi.id = order_items.group_item_id)
  `);
}
// Refunds are tracked per order and per line, so an order with mixed results keeps its status
if (!hasColumn('orders', 'refund_amount')) {
  db.exec('ALTER TABLE orders ADD COLUMN refund_amount NUMERIC NOT NULL DEFAULT 0 CHECK (refund_amount >= 0)');
}
if (!hasColumn('order_items', 'refunded')) {
  db.exec('ALTER TABLE order_items ADD COLUMN refunded INTEGER NOT NULL DEFAULT 0 CHECK (refunded IN (0, 1))');
}
// Orders refunded before amounts were tracked were refunded in full; backfill is idempotent
db.exec("UPDATE orders SET refund_amount = total_amount WHERE status = 'REFUNDED' AND refund_amount = 0");
db.exec(
  "UPDATE order_items SET refunded = 1 WHERE refunded = 0 AND order_id IN (SELECT id FROM orders WHERE status = 'REFUNDED')"
);

// Categories live in the database; seed the defaults only when the table is empty
// so later edits made directly in the database are not overwritten on restart
db.exec('CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE)');
if (db.prepare('SELECT COUNT(*) AS count FROM categories').get().count === 0) {
  const seedCategory = db.prepare('INSERT INTO categories (name) VALUES (?)');
  for (const name of ['Fresh', 'Bakery', 'Grocery', 'Household', 'Other']) {
    seedCategory.run(name);
  }
}

// Mailbox table: system order notifications and organizer-consumer chat share one schema
// (sender_id is NULL for system notifications), created here so existing databases gain it too
db.exec(`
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
`);

// One-time migration: timestamps used to be stored in UTC; everything is now in server local time
if (db.pragma('user_version', { simple: true }) < 1) {
  db.transaction(() => {
    db.exec(`
      UPDATE users SET
        created_at = CASE WHEN created_at != '' THEN datetime(created_at, 'localtime') ELSE created_at END,
        updated_at = CASE WHEN updated_at != '' THEN datetime(updated_at, 'localtime') ELSE updated_at END;
      UPDATE \`groups\` SET created_at = datetime(created_at, 'localtime') WHERE created_at != '';
      UPDATE group_items SET created_at = datetime(created_at, 'localtime') WHERE created_at != '';
      UPDATE orders SET created_at = datetime(created_at, 'localtime') WHERE created_at != '';
      UPDATE cart_items SET created_at = datetime(created_at, 'localtime') WHERE created_at != '';
    `);
    db.pragma('user_version = 1');
  })();
}

module.exports = db;