const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const dbPath = path.join(__dirname, 'spintowin.db');
const db = new sqlite3.Database(dbPath);

// Promisified helpers
db.runAsync = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function (err) {
    if (err) reject(err);
    else resolve(this);
  });
});

db.getAsync = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (err, row) => {
    if (err) reject(err);
    else resolve(row);
  });
});

db.allAsync = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (err, rows) => {
    if (err) reject(err);
    else resolve(rows);
  });
});

async function init() {
  // Enable WAL mode
  await db.runAsync('PRAGMA journal_mode = WAL');

  // Create tables
  await db.runAsync(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    balance INTEGER DEFAULT 0,
    is_admin INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.runAsync(`CREATE TABLE IF NOT EXISTS spin_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    daily_limit INTEGER DEFAULT 5,
    rewards TEXT DEFAULT '[10,20,50,100,200,5,15,30]',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.runAsync(`CREATE TABLE IF NOT EXISTS spins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    points_earned INTEGER NOT NULL,
    spin_type TEXT DEFAULT 'regular',
    spin_date TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  await db.runAsync(`CREATE TABLE IF NOT EXISTS wallet_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    type TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  await db.runAsync(`CREATE TABLE IF NOT EXISTS withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    method TEXT NOT NULL,
    account_info TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    admin_note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  await db.runAsync(`CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT DEFAULT 'info',
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Seed spin config
  const config = await db.getAsync('SELECT COUNT(*) as cnt FROM spin_config');
  if (!config || config.cnt === 0) {
    await db.runAsync("INSERT INTO spin_config (daily_limit, rewards) VALUES (?, ?)", [5, JSON.stringify([10, 20, 50, 100, 200, 5, 15, 30])]);
  }

  // Seed admin user
  const admin = await db.getAsync("SELECT id FROM users WHERE username = 'admin'");
  if (!admin) {
    const hashed = bcrypt.hashSync('admin123', 10);
    await db.runAsync("INSERT INTO users (username, email, password, balance, is_admin) VALUES ('admin', 'admin@spintowin.com', ?, 0, 1)", [hashed]);
    console.log('✅ Admin user created: admin / admin123');
  }

  console.log('✅ Database initialized');
}

init().catch(err => {
  console.error('DB init error:', err);
  process.exit(1);
});

module.exports = db;
