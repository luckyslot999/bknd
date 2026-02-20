const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/spin', require('./routes/spin'));
app.use('/api/wallet', require('./routes/wallet'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));

// Serve admin panel
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin', 'index.html'));
});

// Catch-all: serve user app
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Cron: Reset spins every 3 minutes and notify users
cron.schedule('*/3 * * * *', () => {
    console.log('[CRON] Refreshing daily spin availability notifications...');
    const today = new Date().toISOString().split('T')[0];
    const config = db.prepare('SELECT * FROM spin_config ORDER BY id LIMIT 1').get();
    const dailyLimit = config ? config.daily_limit : 5;

    // Find users who have used all their spins today
    const users = db.prepare(`
    SELECT u.id, COUNT(s.id) as spins_used 
    FROM users u 
    LEFT JOIN spins s ON s.user_id = u.id AND s.spin_date = ? AND s.spin_type = 'regular'
    WHERE u.is_admin = 0
    GROUP BY u.id
    HAVING spins_used >= ?
  `).all(today, dailyLimit);

    if (users.length > 0) {
        // Reset their spins by deleting today's spin records (simulate refresh)
        const deleteSpin = db.prepare("DELETE FROM spins WHERE user_id = ? AND spin_date = ? AND spin_type = 'regular'");
        const notifyUser = db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)');

        const resetAll = db.transaction(() => {
            for (const u of users) {
                deleteSpin.run(u.id, today);
                notifyUser.run(u.id, '🎰 Spins Refreshed!', `Your ${dailyLimit} daily spins are ready! Come spin to earn more points.`, 'success');
            }
        });
        resetAll();
        console.log(`[CRON] Reset spins for ${users.length} users who had used all their spins`);
    }
});

app.listen(PORT, () => {
    console.log(`\n🎰 Spin to Earn server running at http://localhost:${PORT}`);
    console.log(`🔧 Admin panel: http://localhost:${PORT}/admin`);
    console.log(`📋 API base: http://localhost:${PORT}/api`);
    console.log(`👤 Admin credentials: admin / admin123\n`);
});
