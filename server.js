const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const PORT = 3001;
const SECRET_KEY = 'super_secret_key';

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Database setup
const db = new sqlite3.Database('./social.db', (err) => {
    if (err) console.error(err.message);
    console.log('Connected to the social database.');
});

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        bio TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        content TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id INTEGER,
        user_id INTEGER,
        content TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(post_id) REFERENCES posts(id),
        FOREIGN KEY(user_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS likes (
        user_id INTEGER,
        post_id INTEGER,
        PRIMARY KEY(user_id, post_id),
        FOREIGN KEY(user_id) REFERENCES users(id),
        FOREIGN KEY(post_id) REFERENCES posts(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS follows (
        follower_id INTEGER,
        following_id INTEGER,
        PRIMARY KEY(follower_id, following_id),
        FOREIGN KEY(follower_id) REFERENCES users(id),
        FOREIGN KEY(following_id) REFERENCES users(id)
    )`);
});

// Middleware to verify JWT
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.sendStatus(401);

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

// Auth Routes
app.post('/api/register', (req, res) => {
    const { username, password } = req.body;
    const hashedPassword = bcrypt.hashSync(password, 8);

    db.run(`INSERT INTO users (username, password) VALUES (?, ?)`, [username, hashedPassword], function(err) {
        if (err) return res.status(400).send({ message: 'User already exists' });
        res.status(201).send({ id: this.lastID });
    });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
        if (err || !user || !bcrypt.compareSync(password, user.password)) {
            return res.status(401).send({ message: 'Invalid credentials' });
        }
        const token = jwt.sign({ id: user.id, username: user.username }, SECRET_KEY, { expiresIn: '24h' });
        res.send({ token, username: user.username, id: user.id });
    });
});

// Post Routes
app.post('/api/posts', authenticateToken, (req, res) => {
    const { content } = req.body;
    db.run(`INSERT INTO posts (user_id, content) VALUES (?, ?)`, [req.user.id, content], function(err) {
        if (err) return res.status(500).send(err);
        res.status(201).send({ id: this.lastID });
    });
});

app.get('/api/posts', (req, res) => {
    db.all(`SELECT posts.*, users.username, 
            (SELECT COUNT(*) FROM likes WHERE post_id = posts.id) as likes_count,
            (SELECT COUNT(*) FROM comments WHERE post_id = posts.id) as comments_count
            FROM posts JOIN users ON posts.user_id = users.id 
            ORDER BY created_at DESC`, [], (err, rows) => {
        if (err) return res.status(500).send(err);
        res.send(rows);
    });
});

// Comment Routes
app.post('/api/posts/:id/comments', authenticateToken, (req, res) => {
    const { content } = req.body;
    db.run(`INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)`, [req.params.id, req.user.id, content], function(err) {
        if (err) return res.status(500).send(err);
        res.status(201).send({ id: this.lastID });
    });
});

app.get('/api/posts/:id/comments', (req, res) => {
    db.all(`SELECT comments.*, users.username FROM comments JOIN users ON comments.user_id = users.id WHERE post_id = ?`, [req.params.id], (err, rows) => {
        if (err) return res.status(500).send(err);
        res.send(rows);
    });
});

// Like Routes
app.post('/api/posts/:id/like', authenticateToken, (req, res) => {
    db.run(`INSERT INTO likes (user_id, post_id) VALUES (?, ?)`, [req.user.id, req.params.id], (err) => {
        if (err) {
            // If already liked, unlike
            db.run(`DELETE FROM likes WHERE user_id = ? AND post_id = ?`, [req.user.id, req.params.id], (err2) => {
                if (err2) return res.status(500).send(err2);
                res.send({ liked: false });
            });
        } else {
            res.send({ liked: true });
        }
    });
});

// Follow Routes
app.post('/api/users/:id/follow', authenticateToken, (req, res) => {
    if (req.user.id == req.params.id) return res.status(400).send({ message: 'Cannot follow yourself' });
    db.run(`INSERT INTO follows (follower_id, following_id) VALUES (?, ?)`, [req.user.id, req.params.id], (err) => {
        if (err) {
            db.run(`DELETE FROM follows WHERE follower_id = ? AND following_id = ?`, [req.user.id, req.params.id], (err2) => {
                if (err2) return res.status(500).send(err2);
                res.send({ followed: false });
            });
        } else {
            res.send({ followed: true });
        }
    });
});

app.get('/api/users/:id', (req, res) => {
    db.get(`SELECT id, username, bio FROM users WHERE id = ?`, [req.params.id], (err, user) => {
        if (err || !user) return res.status(404).send({ message: 'User not found' });
        
        db.all(`SELECT posts.*, users.username,
                (SELECT COUNT(*) FROM likes WHERE post_id = posts.id) as likes_count,
                (SELECT COUNT(*) FROM comments WHERE post_id = posts.id) as comments_count
                FROM posts JOIN users ON posts.user_id = users.id WHERE user_id = ? ORDER BY created_at DESC`, [req.params.id], (err, posts) => {
            db.get(`SELECT COUNT(*) as followers FROM follows WHERE following_id = ?`, [req.params.id], (err, followers) => {
                db.get(`SELECT COUNT(*) as following FROM follows WHERE follower_id = ?`, [req.params.id], (err, following) => {
                    res.send({ ...user, posts, followers: followers.followers, following: following.following });
                });
            });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
}).on('error', (err) => {
    console.error('Server error:', err);
});

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
});
