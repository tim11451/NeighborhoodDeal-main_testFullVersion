// Rebuilds the demo database from scratch: clears every table, then inserts
// organizers, consumers, groups, items, orders and carts.
// Run: node database/seed.js
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');
const groupsRepo = require('../src/repositories/groups');

const PASSWORD = '123456';
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 10);

// Demo photos and avatars live on OSS so the seed works on any machine
const OSS_BASE = 'https://neighborhood-deals.oss-cn-hongkong.aliyuncs.com';
const product = (slug) => `${OSS_BASE}/seed/products/${slug}.jpg`;
const avatar = (name) => `${OSS_BASE}/seed/avatars/${name.toLowerCase().replace(/\s+/g, '-')}.jpg`;

const pad = (value) => String(value).padStart(2, '0');

// Deadlines are stored the way the datetime-local input sends them: YYYY-MM-DDTHH:MM
function dayOffset(days, hour = 20, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Groups that are still live stay open for a week from the moment the seed runs
function weekFromNow() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const ORGANIZERS = [
  { name: 'Olivia Grant', email: 'org@test.com', phone: '9123 4567', address: 'Flat B, 12A Garden Road, Mid-Levels' },
  { name: 'Maria Lopez', email: 'maria@test.com', phone: '6234 5678', address: '45 Oak Avenue, Unit 2B, Kennedy Town' },
  { name: 'David Chen', email: 'david@test.com', phone: '9876 1234', address: '8 River Road, Gate C, Shau Kei Wan' },
  { name: 'Emma Wilson', email: 'emma@test.com', phone: '6123 8899', address: '230 Maple Lane, Building A, Tai Po' },
  { name: 'Kenji Tanaka', email: 'kenji@test.com', phone: '9012 3456', address: '17 Harbour Street, Shop 3, Sai Ying Pun' },
  { name: 'Priya Sharma', email: 'priya@test.com', phone: '5432 1122', address: '6 Park Lane, Block D, Ho Man Tin' },
];

const CONSUMERS = [
  { name: 'Sophie Lau', email: 'user@test.com', phone: '9123 0001', address: 'Room 1203, Tower B, 88 Nathan Road, Mong Kok' },
  { name: 'Alice Chan', email: 'alice@test.com', phone: '9688 2211', address: '12A Garden Road, Flat 3, Mid-Levels' },
  { name: 'Ben Ho', email: 'ben@test.com', phone: '6233 8899', address: '9B Nathan Road, Room 801, Jordan' },
  { name: 'Chloe Lam', email: 'chloe@test.com', phone: '6112 3344', address: '66 King Street, Unit 12, North Point' },
  { name: 'Daniel Wong', email: 'daniel@test.com', phone: '9011 7788', address: '21 Queen Road, Block 2, Central' },
  { name: 'Eva Ng', email: 'eva@test.com', phone: '5400 6677', address: '5 Star Street, Flat 7A, Wan Chai' },
  { name: 'Frank Liu', email: 'frank@test.com', phone: '9877 6655', address: '303 Canton Road, Tower B, Tsim Sha Tsui' },
  { name: 'Grace Cheung', email: 'grace@test.com', phone: '9412 3366', address: '18 Shelter Street, Flat C, Causeway Bay' },
  { name: 'Henry Kwok', email: 'henry@test.com', phone: '6655 4433', address: 'Room 1508, 99 Java Road, North Point' },
  { name: 'Isabel Reyes', email: 'isabel@test.com', phone: '9088 7123', address: 'Unit 5, 27 Elgin Street, Soho' },
  { name: 'Jason Tse', email: 'jason@test.com', phone: '6377 2288', address: 'Flat 12B, 3 Healthy Street, Quarry Bay' },
  { name: 'Karen Yip', email: 'karen@test.com', phone: '5221 9900', address: '8A Waterloo Road, Room 602, Yau Ma Tei' },
  { name: 'Leo Martins', email: 'leo@test.com', phone: '9700 1245', address: '41 Staunton Street, 2/F, Central' },
  { name: 'Mia Fernandez', email: 'mia@test.com', phone: '6109 8877', address: '15A Mosque Street, Flat 4, Mid-Levels' },
  { name: 'Nathan Chiu', email: 'nathan@test.com', phone: '9588 1020', address: 'Shop B, 52 Bonham Strand, Sheung Wan' },
  { name: 'Wendy Tsang', email: 'wendy@test.com', phone: '5602 4812', address: '11H, 1 Tai Hang Road, Tai Hang' },
];

const GROUPS = [
  {
    key: 'produce',
    organizer: 'org@test.com',
    title: 'Fresh Produce Corner',
    category: 'Fresh',
    pickup_address: 'Flat B, 12A Garden Road (lobby)',
    deadline: weekFromNow(),
    createdDays: 10,
    items: [
      { key: 'fuji-apples', name: 'Fuji Apples', spec: '1 kg bag', price: 32, stock: 60, min: 10, desc: 'Crisp and sweet Fuji apples picked this week. Great for snacking or baking.' },
      { key: 'cherry-tomatoes', name: 'Cherry Tomatoes', spec: '500 g punnet', price: 24, stock: 45, min: 8, desc: 'Vine-ripened cherry tomatoes with a bright, tangy bite.' },
      { key: 'baby-spinach', name: 'Baby Spinach', spec: '300 g bag', price: 18, stock: 40, min: 6, desc: 'Tender baby spinach leaves, washed and ready for salads or stir-fries.' },
      { key: 'avocado', name: 'Hass Avocados', spec: 'Pack of 4', price: 39, stock: 36, min: 6, desc: 'Creamy Hass avocados, delivered ripe and ready to eat.' },
      { key: 'grapes', name: 'Seedless Green Grapes', spec: '800 g bunch', price: 46, stock: 30, min: 5, desc: 'Plump seedless green grapes, chilled straight from the market.' },
    ],
  },
  {
    key: 'bakery',
    organizer: 'org@test.com',
    title: 'Weekend Bakery Batch',
    category: 'Bakery',
    pickup_address: 'Flat B, 12A Garden Road (lobby)',
    deadline: weekFromNow(),
    createdDays: 6,
    items: [
      { key: 'sourdough', name: 'Sourdough Loaf', spec: '800 g loaf', price: 42, stock: 30, min: 5, desc: 'Naturally leavened sourdough with a crackling crust and open crumb.' },
      { key: 'croissant', name: 'Butter Croissants', spec: 'Box of 6', price: 58, stock: 24, min: 4, desc: 'Laminated with French butter, baked the morning of pickup.' },
      { key: 'cinnamon-roll', name: 'Cinnamon Rolls', spec: 'Box of 4', price: 48, stock: 20, min: 4, desc: 'Soft cinnamon rolls with a vanilla glaze. Warm them up for 3 minutes.' },
      { key: 'bagel', name: 'Bagels', spec: 'Pack of 6', price: 36, stock: 30, min: 5, desc: 'Hand-rolled, boiled and baked. Plain, ready to toast.' },
    ],
  },
  {
    key: 'seafood',
    organizer: 'maria@test.com',
    title: 'Seafood & Meat Pickup',
    category: 'Fresh',
    pickup_address: '45 Oak Avenue, Unit 2B (cold storage)',
    deadline: weekFromNow(),
    createdDays: 8,
    items: [
      { key: 'salmon-fillet', name: 'Atlantic Salmon Fillet', spec: '500 g, skin on', price: 128, stock: 24, min: 4, desc: 'Fresh Atlantic salmon, cut to order and kept on ice until pickup.' },
      { key: 'chicken-breast', name: 'Free-Range Chicken Breast', spec: '1 kg, boneless', price: 88, stock: 30, min: 5, desc: 'Free-range chicken breast, trimmed and vacuum packed.' },
      { key: 'prawns', name: 'Tiger Prawns', spec: '500 g, frozen', price: 96, stock: 20, min: 4, desc: 'Peeled and deveined tiger prawns, flash frozen at sea.' },
    ],
  },
  {
    key: 'pantry',
    organizer: 'maria@test.com',
    title: 'Pantry Staples Group Buy',
    category: 'Grocery',
    pickup_address: '45 Oak Avenue, Unit 2B',
    deadline: weekFromNow(),
    createdDays: 9,
    items: [
      { key: 'olive-oil', name: 'Extra Virgin Olive Oil', spec: '500 ml bottle', price: 78, stock: 40, min: 6, desc: 'Cold-pressed extra virgin olive oil, single estate, harvest 2026.' },
      { key: 'jasmine-rice', name: 'Jasmine Rice', spec: '5 kg bag', price: 96, stock: 36, min: 6, desc: 'Fragrant Thai jasmine rice, new season crop.' },
      { key: 'rolled-oats', name: 'Rolled Oats', spec: '1 kg bag', price: 32, stock: 40, min: 6, desc: 'Wholegrain rolled oats for porridge, granola and overnight oats.' },
      { key: 'peanut-butter', name: 'Peanut Butter', spec: '500 g jar', price: 45, stock: 30, min: 5, desc: 'Two ingredients only: roasted peanuts and a pinch of salt.' },
    ],
  },
  {
    key: 'home',
    organizer: 'emma@test.com',
    title: 'Home Essentials Bundle',
    category: 'Household',
    pickup_address: '230 Maple Lane, Building A (concierge)',
    deadline: weekFromNow(),
    createdDays: 5,
    items: [
      { key: 'laundry-detergent', name: 'Laundry Detergent Pods', spec: '40 pods', price: 89, stock: 50, min: 8, desc: 'Concentrated laundry pods that dissolve in cold water. Fresh linen scent.' },
      { key: 'paper-towels', name: 'Bamboo Paper Towels', spec: '4 rolls', price: 52, stock: 45, min: 8, desc: 'Strong, absorbent kitchen towels made from bamboo pulp.' },
      { key: 'dish-soap', name: 'Dish Soap', spec: '750 ml, lemon', price: 28, stock: 60, min: 10, desc: 'Plant-based dish soap that cuts grease without drying your hands.' },
    ],
  },
  {
    key: 'coffeetea',
    organizer: 'emma@test.com',
    title: 'Coffee & Tea Lovers',
    category: 'Other',
    pickup_address: '230 Maple Lane, Building A (concierge)',
    deadline: weekFromNow(),
    createdDays: 12,
    items: [
      { key: 'coffee-beans', name: 'Single-Origin Coffee Beans', spec: '250 g, medium roast', price: 108, stock: 30, min: 5, desc: 'Ethiopian single-origin beans, roasted 48 hours before pickup.' },
      { key: 'matcha', name: 'Japanese Matcha Powder', spec: '100 g tin', price: 132, stock: 20, min: 4, desc: 'Ceremonial-grade matcha from Uji, stone-milled and sealed in a tin.' },
      { key: 'black-tea', name: 'Assam Black Tea', spec: '200 g loose leaf', price: 68, stock: 25, min: 4, desc: 'Full-bodied second-flush Assam, malty and perfect with milk.' },
      { key: 'honey', name: 'Wildflower Honey', spec: '500 g jar', price: 62, stock: 25, min: 4, desc: 'Raw wildflower honey from a single apiary, unfiltered and unheated.' },
    ],
  },
  {
    key: 'snacks',
    organizer: 'david@test.com',
    title: 'Asian Snack Box',
    category: 'Grocery',
    pickup_address: '8 River Road, Gate C',
    deadline: weekFromNow(),
    createdDays: 3,
    items: [
      { key: 'mochi', name: 'Mochi Assortment', spec: 'Box of 12', price: 78, stock: 24, min: 4, desc: 'Assorted mochi: matcha, red bean and black sesame.' },
      { key: 'seaweed-sheets', name: 'Nori Seaweed Sheets', spec: '50 sheets', price: 45, stock: 30, min: 5, desc: 'Toasted nori sheets for sushi, onigiri or snacking.' },
      { key: 'instant-noodles', name: 'Instant Ramen Pack', spec: 'Pack of 5', price: 38, stock: 40, min: 6, desc: 'Springy noodles with a rich shrimp broth sachet. Ready in 3 minutes.' },
      { key: 'tofu', name: 'Silky Tofu', spec: '2 x 300 g', price: 22, stock: 30, min: 5, desc: 'Smooth silken tofu, perfect for soups and cold dishes.' },
    ],
  },
  {
    key: 'veggie',
    organizer: 'david@test.com',
    title: 'Organic Veggie Box',
    category: 'Fresh',
    pickup_address: '8 River Road, Gate C',
    deadline: weekFromNow(),
    createdDays: 7,
    status: 'CLOSED',
    items: [
      { key: 'carrots', name: 'Organic Carrots', spec: '1 kg bunch', price: 26, stock: 40, min: 6, desc: 'Rainbow carrots with the tops on, grown without synthetic pesticides.' },
      { key: 'broccoli', name: 'Broccoli Crowns', spec: '2 heads', price: 30, stock: 36, min: 6, desc: 'Tight, deep-green broccoli crowns. Great for steaming or roasting.' },
      { key: 'sweet-potato', name: 'Sweet Potatoes', spec: '1.5 kg', price: 34, stock: 30, min: 5, desc: 'Orange-fleshed sweet potatoes, cured for extra sweetness.' },
    ],
  },
  {
    key: 'pastry',
    organizer: 'kenji@test.com',
    title: 'Weekend Pastry Run',
    category: 'Bakery',
    pickup_address: '17 Harbour Street, Shop 3',
    deadline: dayOffset(-2, 19),
    createdDays: 14,
    items: [
      { key: 'fruit-tart', name: 'Fresh Fruit Tart', spec: '9 inch, serves 8', price: 168, stock: 12, min: 3, desc: 'Buttery tart shell with vanilla custard and seasonal fruit.' },
      { key: 'cheesecake', name: 'Baked Cheesecake', spec: '8 inch', price: 158, stock: 12, min: 3, desc: 'New York style baked cheesecake with a digestive biscuit base.' },
      { key: 'brownie', name: 'Chocolate Brownie', spec: 'Box of 6', price: 88, stock: 15, min: 4, desc: 'Fudgy dark chocolate brownies with roasted hazelnuts.' },
      { key: 'eggs', name: 'Free-Range Eggs', spec: 'Dozen', price: 42, stock: 20, min: 10, desc: 'Large free-range eggs from a local farm, collected daily.' },
    ],
  },
  {
    key: 'veggie-past',
    organizer: 'priya@test.com',
    title: 'Green Grocers Veggie Box',
    category: 'Fresh',
    pickup_address: '6 Park Lane, Block D (lobby)',
    deadline: dayOffset(-4, 19),
    createdDays: 18,
    items: [
      { key: 'carrots-green', image: 'carrots', name: 'Organic Carrots', spec: '1 kg bunch', price: 26, stock: 40, min: 8, desc: 'Rainbow carrots with the tops on, grown without synthetic pesticides.' },
      { key: 'broccoli-green', image: 'broccoli', name: 'Broccoli Crowns', spec: '2 heads', price: 30, stock: 36, min: 6, desc: 'Tight, deep-green broccoli crowns. Great for steaming or roasting.' },
      { key: 'sweet-potato-green', image: 'sweet-potato', name: 'Sweet Potatoes', spec: '1.5 kg', price: 34, stock: 30, min: 6, desc: 'Orange-fleshed sweet potatoes, cured for extra sweetness.' },
    ],
  },
];

// [buyer email, group key, status, age in hours, [[item key, quantity], ...], final status after settlement]
const ORDERS = [
  ['alice@test.com', 'produce', 'PAID', 30, [['fuji-apples', 2], ['avocado', 1]]],
  ['ben@test.com', 'produce', 'PAID', 26, [['cherry-tomatoes', 3], ['baby-spinach', 2]]],
  ['chloe@test.com', 'produce', 'READY', 20, [['grapes', 1]]],
  ['daniel@test.com', 'produce', 'COMPLETED', 48, [['fuji-apples', 4]]],
  ['user@test.com', 'produce', 'PAID', 3, [['fuji-apples', 2], ['baby-spinach', 1]]],
  ['grace@test.com', 'produce', 'PAID', 5, [['avocado', 2]]],
  ['henry@test.com', 'produce', 'PAID', 8, [['cherry-tomatoes', 1], ['grapes', 1]]],
  ['isabel@test.com', 'produce', 'PAID', 12, [['fuji-apples', 1]]],
  ['jason@test.com', 'produce', 'READY', 22, [['cherry-tomatoes', 2]]],
  ['karen@test.com', 'produce', 'PAID', 2, [['baby-spinach', 3]]],
  ['leo@test.com', 'produce', 'PENDING_PAYMENT', 0.1, [['fuji-apples', 1]]],
  ['mia@test.com', 'produce', 'CANCELLED', 26, [['fuji-apples', 1], ['grapes', 1]]],

  ['alice@test.com', 'bakery', 'PAID', 18, [['croissant', 2]]],
  ['eva@test.com', 'bakery', 'PAID', 16, [['sourdough', 1], ['bagel', 1]]],
  ['frank@test.com', 'bakery', 'PAID', 12, [['bagel', 2]]],
  ['mia@test.com', 'bakery', 'PAID', 10, [['cinnamon-roll', 2]]],
  ['nathan@test.com', 'bakery', 'PAID', 6, [['croissant', 1]]],
  ['wendy@test.com', 'bakery', 'PAID', 9, [['sourdough', 2]]],
  ['daniel@test.com', 'bakery', 'PENDING_PAYMENT', 0.2, [['bagel', 1]]],
  ['henry@test.com', 'bakery', 'CANCELLED', 20, [['croissant', 1]]],

  ['ben@test.com', 'seafood', 'PAID', 22, [['salmon-fillet', 2], ['prawns', 1]]],
  ['chloe@test.com', 'seafood', 'PAID', 9, [['chicken-breast', 2]]],
  ['isabel@test.com', 'seafood', 'PAID', 14, [['salmon-fillet', 1]]],
  ['jason@test.com', 'seafood', 'PAID', 7, [['prawns', 2]]],
  ['karen@test.com', 'seafood', 'PAID', 4, [['chicken-breast', 1]]],
  ['leo@test.com', 'seafood', 'READY', 19, [['salmon-fillet', 1], ['chicken-breast', 2]]],

  ['daniel@test.com', 'pantry', 'PAID', 14, [['jasmine-rice', 2]]],
  ['alice@test.com', 'pantry', 'READY', 10, [['olive-oil', 1]]],
  ['nathan@test.com', 'pantry', 'PAID', 11, [['rolled-oats', 3]]],
  ['wendy@test.com', 'pantry', 'PAID', 8, [['peanut-butter', 2], ['olive-oil', 1]]],
  ['user@test.com', 'pantry', 'PAID', 2, [['rolled-oats', 1]]],
  ['mia@test.com', 'pantry', 'PAID', 16, [['jasmine-rice', 1]]],
  ['grace@test.com', 'pantry', 'PAID', 6, [['peanut-butter', 1]]],

  ['eva@test.com', 'home', 'PAID', 11, [['laundry-detergent', 2]]],
  ['frank@test.com', 'home', 'PAID', 7, [['paper-towels', 3], ['dish-soap', 2]]],
  ['grace@test.com', 'home', 'PAID', 15, [['paper-towels', 1], ['dish-soap', 3]]],
  ['henry@test.com', 'home', 'PAID', 5, [['laundry-detergent', 1]]],
  ['karen@test.com', 'home', 'PAID', 1, [['dish-soap', 2]]],
  ['daniel@test.com', 'home', 'COMPLETED', 30, [['laundry-detergent', 1]]],

  ['alice@test.com', 'coffeetea', 'PAID', 8, [['coffee-beans', 1]]],
  ['chloe@test.com', 'coffeetea', 'PAID', 6, [['matcha', 2]]],
  ['daniel@test.com', 'coffeetea', 'PAID', 5, [['honey', 1], ['black-tea', 1]]],
  ['user@test.com', 'coffeetea', 'PAID', 3, [['black-tea', 1]]],
  ['leo@test.com', 'coffeetea', 'PAID', 13, [['coffee-beans', 2]]],
  ['mia@test.com', 'coffeetea', 'PAID', 17, [['matcha', 1]]],
  ['nathan@test.com', 'coffeetea', 'PAID', 21, [['honey', 2]]],
  ['isabel@test.com', 'coffeetea', 'PAID', 24, [['coffee-beans', 1], ['black-tea', 2]]],

  ['eva@test.com', 'snacks', 'PAID', 4, [['mochi', 2]]],
  ['frank@test.com', 'snacks', 'PAID', 3, [['instant-noodles', 3]]],
  ['jason@test.com', 'snacks', 'PAID', 4, [['mochi', 1]]],
  ['henry@test.com', 'snacks', 'PAID', 2, [['instant-noodles', 2]]],
  ['wendy@test.com', 'snacks', 'PAID', 6, [['seaweed-sheets', 2]]],
  ['nathan@test.com', 'snacks', 'PAID', 8, [['tofu', 2]]],

  ['ben@test.com', 'veggie', 'PAID', 28, [['carrots', 3], ['broccoli', 2]]],
  ['grace@test.com', 'veggie', 'PAID', 26, [['sweet-potato', 2]]],
  ['henry@test.com', 'veggie', 'PAID', 24, [['broccoli', 1]]],
  ['isabel@test.com', 'veggie', 'READY', 22, [['carrots', 2]]],

  // Weekend Pastry Run settles when the seed runs endExpired(): eggs misses its minimum
  ['alice@test.com', 'pastry', 'PAID', 60, [['fruit-tart', 1], ['brownie', 1]]],
  ['ben@test.com', 'pastry', 'PAID', 58, [['brownie', 1]]],
  ['chloe@test.com', 'pastry', 'PAID', 54, [['eggs', 7]]],
  ['daniel@test.com', 'pastry', 'PAID', 50, [['cheesecake', 4]], 'READY'],
  ['eva@test.com', 'pastry', 'PAID', 46, [['fruit-tart', 5]], 'COMPLETED'],
  ['frank@test.com', 'pastry', 'PAID', 70, [['cheesecake', 2]], 'COMPLETED'],
  ['user@test.com', 'pastry', 'PAID', 66, [['eggs', 2]]],

  // Green Grocers Veggie Box never reached any minimum and is refunded in full
  ['alice@test.com', 'veggie-past', 'PAID', 120, [['carrots-green', 2], ['broccoli-green', 1]]],
  ['ben@test.com', 'veggie-past', 'PAID', 118, [['sweet-potato-green', 2]]],
  ['chloe@test.com', 'veggie-past', 'PAID', 110, [['broccoli-green', 1]]],
  ['daniel@test.com', 'veggie-past', 'PAID', 108, [['carrots-green', 1]]],
  ['eva@test.com', 'veggie-past', 'PAID', 104, [['sweet-potato-green', 1]]],
];

// [buyer email, group key, item key, quantity]
const CART = [
  ['user@test.com', 'bakery', 'croissant', 1],
  ['user@test.com', 'snacks', 'mochi', 2],
  ['user@test.com', 'produce', 'baby-spinach', 1],
  ['alice@test.com', 'home', 'dish-soap', 1],
  ['chloe@test.com', 'coffeetea', 'matcha', 1],
  ['henry@test.com', 'pantry', 'rolled-oats', 2],
  ['mia@test.com', 'produce', 'avocado', 1],
];

const nowOffset = (hours) => db.prepare("SELECT datetime('now', 'localtime', ?) AS value").get(`-${hours} hours`).value;

function reset() {
  db.exec(`
    DELETE FROM messages;
    DELETE FROM order_items;
    DELETE FROM orders;
    DELETE FROM cart_items;
    DELETE FROM group_items;
    DELETE FROM \`groups\`;
    DELETE FROM users;
    DELETE FROM sqlite_sequence;
  `);
}

function seed() {
  reset();

  const userIds = new Map();
  const insertUser = db.prepare(
    `INSERT INTO users (name, email, password, role, phone, avatar, address, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
  );
  for (const user of ORGANIZERS) {
    const createdAt = nowOffset(24 * 45);
    userIds.set(
      user.email,
      insertUser.run(user.name, user.email, PASSWORD_HASH, 'organizer', user.phone, avatar(user.name), user.address, createdAt, createdAt)
        .lastInsertRowid
    );
  }
  for (const user of CONSUMERS) {
    const createdAt = nowOffset(24 * 25);
    userIds.set(
      user.email,
      insertUser.run(user.name, user.email, PASSWORD_HASH, 'consumer', user.phone, avatar(user.name), user.address, createdAt, createdAt)
        .lastInsertRowid
    );
  }

  const insertGroup = db.prepare(
    `INSERT INTO \`groups\` (organizer_id, title, category, pickup_address, deadline, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertItem = db.prepare(
    `INSERT INTO group_items (group_id, name, image_url, specification, description, price, stock, total_stock, min_quantity)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const groupIds = new Map();
  const itemIds = new Map();
  for (const group of GROUPS) {
    const groupId = insertGroup.run(
      userIds.get(group.organizer),
      group.title,
      group.category,
      group.pickup_address,
      group.deadline,
      group.status ?? 'OPEN',
      nowOffset(24 * group.createdDays)
    ).lastInsertRowid;
    groupIds.set(group.key, groupId);
    for (const item of group.items) {
      itemIds.set(
        item.key,
        insertItem.run(
          groupId,
          item.name,
          product(item.image ?? item.key),
          item.spec,
          item.desc,
          item.price,
          item.stock,
          item.stock,
          item.min
        ).lastInsertRowid
      );
    }
  }

  const insertOrder = db.prepare(
    'INSERT INTO orders (user_id, group_id, total_amount, status, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const insertOrderItem = db.prepare(
    `INSERT INTO order_items (order_id, group_item_id, quantity, price, name, specification, image_url)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const itemDetails = db.prepare('SELECT name, specification, price, image_url FROM group_items WHERE id = ?');

  const orderIds = [];
  const orderIdByBuyerGroup = new Map();
  const createOrders = db.transaction(() => {
    for (const [email, groupKey, status, age, lines] of ORDERS) {
      const total = lines.reduce((sum, [itemKey, quantity]) => {
        return sum + itemDetails.get(itemIds.get(itemKey)).price * quantity;
      }, 0);
      const createdAt = nowOffset(age);
      const orderId = insertOrder.run(userIds.get(email), groupIds.get(groupKey), total, status, createdAt).lastInsertRowid;
      orderIds.push(orderId);
      orderIdByBuyerGroup.set(`${email}|${groupKey}`, orderId);
      for (const [itemKey, quantity] of lines) {
        const itemId = itemIds.get(itemKey);
        const item = itemDetails.get(itemId);
        insertOrderItem.run(orderId, itemId, quantity, item.price, item.name, item.specification, item.image_url);
      }
    }
  });
  createOrders();

  const insertCart = db.prepare('INSERT INTO cart_items (user_id, group_item_id, quantity) VALUES (?, ?, ?)');
  for (const [email, groupKey, itemKey, quantity] of CART) {
    insertCart.run(userIds.get(email), itemIds.get(itemKey), quantity);
  }

  // Groups whose deadline has passed are settled exactly like the server does at runtime
  groupsRepo.endExpired();

  // Pick-up progress only starts once a group has settled, so it is applied afterwards
  const settleAfter = db.prepare('UPDATE orders SET status = ? WHERE id = ?');
  ORDERS.forEach((order, index) => {
    if (order[5]) {
      settleAfter.run(order[5], orderIds[index]);
    }
  });

  // Remaining stock is always the total minus the units orders still hold
  db.exec(`
    UPDATE group_items SET stock = MAX(0, total_stock - COALESCE(
      (SELECT SUM(oi.quantity) FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.group_item_id = group_items.id AND o.status != 'CANCELLED'), 0))
  `);

  // Demo mailbox: a chat thread between the demo user and Olivia, plus two order updates
  const demoUser = userIds.get('user@test.com');
  const demoOrganizer = userIds.get('org@test.com');
  const insertMessage = db.prepare(
    `INSERT INTO messages (sender_id, recipient_id, type, order_id, group_id, title, content, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertMessage.run(
    demoOrganizer,
    demoUser,
    'CHAT',
    null,
    null,
    '',
    'Hi Sophie! The apples arrive Thursday evening. Let me know if you need a different pickup time.',
    0,
    nowOffset(4)
  );
  insertMessage.run(
    demoUser,
    demoOrganizer,
    'CHAT',
    null,
    null,
    '',
    'Thanks! Thursday after 7pm works for me.',
    1,
    nowOffset(3)
  );
  const pastryOrderId = orderIdByBuyerGroup.get('user@test.com|pastry');
  if (pastryOrderId) {
    const pastryOrder = db
      .prepare('SELECT id, group_id, total_amount, refund_amount FROM orders WHERE id = ?')
      .get(pastryOrderId);
    insertMessage.run(
      null,
      demoUser,
      'ORDER',
      pastryOrder.id,
      pastryOrder.group_id,
      `Payment received for order #${pastryOrder.id}`,
      `We received your payment of $${Number(pastryOrder.total_amount).toFixed(2)} for "Weekend Pastry Run". The organizer has been notified.`,
      1,
      nowOffset(65)
    );
    if (Number(pastryOrder.refund_amount) > 0) {
      insertMessage.run(
        null,
        demoUser,
        'ORDER',
        pastryOrder.id,
        pastryOrder.group_id,
        `Part of order #${pastryOrder.id} was refunded`,
        `"Weekend Pastry Run" has formed, but some items did not reach their minimum quantity. $${Number(pastryOrder.refund_amount).toFixed(2)} has been refunded. Pickup at 17 Harbour Street, Shop 3.`,
        0,
        nowOffset(1)
      );
    }
  }

  return { groupIds, itemIds };
}

seed();

const summary = db
  .prepare(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE role = 'organizer') AS organizers,
       (SELECT COUNT(*) FROM users WHERE role = 'consumer') AS consumers,
       (SELECT COUNT(*) FROM \`groups\`) AS groups_count,
       (SELECT COUNT(*) FROM group_items) AS items,
       (SELECT COUNT(*) FROM orders) AS orders,
       (SELECT COUNT(*) FROM cart_items) AS carts`
  )
  .get();
console.log('Seed complete:', summary);
console.log(`All accounts use the password "${PASSWORD}".`);
console.log('Organizers: org@test.com, maria@test.com, david@test.com, emma@test.com, kenji@test.com, priya@test.com');
console.log('Consumers:  user@test.com (demo), alice@test.com, ben@test.com, chloe@test.com, daniel@test.com, eva@test.com, frank@test.com, grace@test.com, henry@test.com, isabel@test.com, jason@test.com, karen@test.com, leo@test.com, mia@test.com, nathan@test.com, wendy@test.com');