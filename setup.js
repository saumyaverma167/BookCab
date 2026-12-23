const fs = require('fs');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { DB_HOST, DB_USER, DB_PASSWORD, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

(async () => {
  const db = await mysql.createConnection({ host: DB_HOST, user: DB_USER, password: DB_PASSWORD, multipleStatements: true });
  await db.query(fs.readFileSync('schema.sql', 'utf8'));
  await db.execute("INSERT IGNORE INTO users (name,email,password_hash,role) VALUES ('Admin',?,?,'admin')",
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]);
  await db.end();
  console.log('Database ready.');
})().catch(e => { console.error(e.message); process.exit(1); });
