const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { DB_HOST, DB_USER, DB_PASSWORD, JWT_SECRET, PORT = 3000 } = process.env;

const db = mysql.createPool({ host: DB_HOST, user: DB_USER, password: DB_PASSWORD, database: 'bookcab' });
const app = express();
app.use(express.json());
app.use(express.static('public'));

// Demo locations as (x, y) positions in km, so no paid maps API is needed
const PLACES = {
  'Central Station': [0, 0], 'Airport': [-9, -8], 'City Mall': [4, 3], 'University': [2, 9],
  'Tech Park': [11, -2], 'Old Market': [-4, 2], 'General Hospital': [1, -5]
};
const CABS = { mini: { base: 40, perKm: 11 }, sedan: { base: 60, perKm: 14 }, suv: { base: 90, perKm: 19 } };

// Fare is always calculated on the server so it cannot be tampered with
function quote({ pickup, dropoff, type }) {
  if (!Object.hasOwn(PLACES, pickup) || !Object.hasOwn(PLACES, dropoff) || !Object.hasOwn(CABS, type) || pickup === dropoff) return null;
  const [a, b] = [PLACES[pickup], PLACES[dropoff]];
  const km = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3 * 10) / 10;
  return { km, fare: Math.round(CABS[type].base + km * CABS[type].perKm) };
}

const sign = u => ({ token: jwt.sign({ id: u.id, role: u.role }, JWT_SECRET, { expiresIn: '1d' }), name: u.name, role: u.role });

function auth(req, res, next) {
  try {
    req.user = jwt.verify((req.headers.authorization || '').slice(7), JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again.' });
  }
}

app.get('/api/places', (req, res) => res.json(Object.keys(PLACES)));

app.post('/api/register', async (req, res) => {
  const { name = '', email = '', password = '' } = req.body;
  if (!name.trim() || !email.includes('@') || password.length < 6)
    return res.status(400).json({ error: 'Enter a name, a valid email and a password of 6+ characters.' });
  try {
    const [r] = await db.execute('INSERT INTO users (name,email,password_hash) VALUES (?,?,?)',
      [name.trim(), email.toLowerCase(), await bcrypt.hash(password, 10)]);
    res.json(sign({ id: r.insertId, name: name.trim(), role: 'rider' }));
  } catch (e) {
    if (e.code !== 'ER_DUP_ENTRY') throw e;
    res.status(409).json({ error: 'That email is already registered. Log in instead.' });
  }
});

app.post('/api/login', async (req, res) => {
  const { email = '', password = '' } = req.body;
  const [[u]] = await db.execute('SELECT * FROM users WHERE email=?', [email.toLowerCase()]);
  if (!u || !(await bcrypt.compare(password, u.password_hash)))
    return res.status(401).json({ error: 'Wrong email or password.' });
  res.json(sign(u));
});

app.post('/api/quote', (req, res) => {
  const q = quote(req.body);
  q ? res.json(q) : res.status(400).json({ error: 'Choose two different places.' });
});

app.post('/api/rides', auth, async (req, res) => {
  const q = quote(req.body);
  if (!q) return res.status(400).json({ error: 'Choose two different places.' });
  const { pickup, dropoff, type } = req.body;
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    // FOR UPDATE locks the row so two riders cannot get the same driver
    const [[d]] = await conn.execute('SELECT * FROM drivers WHERE type=? AND available=TRUE LIMIT 1 FOR UPDATE', [type]);
    if (!d) {
      await conn.rollback();
      return res.status(409).json({ error: 'No cab of this type is free. Try another type.' });
    }
    await conn.execute('UPDATE drivers SET available=FALSE WHERE id=?', [d.id]);
    await conn.execute('INSERT INTO rides (user_id,driver_id,pickup,dropoff,km,fare) VALUES (?,?,?,?,?,?)',
      [req.user.id, d.id, pickup, dropoff, q.km, q.fare]);
    await conn.commit();
    res.json({ driver: d.name, plate: d.plate });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

app.get('/api/rides', auth, async (req, res) => {
  const admin = req.user.role === 'admin';
  const [rows] = await db.execute(
    `SELECT r.*, d.name AS driver, d.plate, u.name AS rider FROM rides r
     JOIN drivers d ON d.id=r.driver_id JOIN users u ON u.id=r.user_id
     ${admin ? '' : 'WHERE r.user_id=?'} ORDER BY r.id DESC`, admin ? [] : [req.user.id]);
  res.json(rows);
});

// Riders can cancel their own ride; admin can also mark it completed
app.patch('/api/rides/:id', auth, async (req, res) => {
  const { status } = req.body;
  const admin = req.user.role === 'admin';
  if (status !== 'cancelled' && !(admin && status === 'completed'))
    return res.status(403).json({ error: 'You cannot do that.' });
  const [r] = await db.execute(
    `UPDATE rides r JOIN drivers d ON d.id=r.driver_id SET r.status=?, d.available=TRUE
     WHERE r.id=? AND r.status='booked' ${admin ? '' : 'AND r.user_id=?'}`,
    admin ? [status, req.params.id] : [status, req.params.id, req.user.id]);
  r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: 'Ride not found or already closed.' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error. Check the terminal.' });
});

app.listen(PORT, () => console.log(`BookCab running at http://localhost:${PORT}`));
