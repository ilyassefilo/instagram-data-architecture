# Souad

import sqlite3, random, hashlib
from faker import Faker

fake = Faker("fr_FR")
N = 1000
PRIVATE_RATIO = 0.2  # 20% of accounts are private

db = sqlite3.connect("fake_app.db")
db.executescript("""
DROP TABLE IF EXISTS login_credentials;
DROP TABLE IF EXISTS profile;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE,
  bio TEXT,
  profile_picture_url TEXT
);
CREATE TABLE profile (
  user_id INTEGER UNIQUE REFERENCES users(id),
  account_status TEXT DEFAULT 'active',
  is_private BOOLEAN DEFAULT 0,
  user_role TEXT DEFAULT 'user',
  created_at DATE,
  updated_at DATE
);
CREATE TABLE login_credentials (
  user_id INTEGER REFERENCES users(id),
  email TEXT,
  password TEXT,
  phone_number TEXT
);
""")

for _ in range(N):
    cur = db.execute(
        "INSERT INTO users (username, bio, profile_picture_url) VALUES (?,?,?)",
        (fake.unique.user_name(), fake.sentence(nb_words=12),
         f"https://i.pravatar.cc/150?u={fake.uuid4()}"))
    uid = cur.lastrowid
    created = fake.date_between("-3y", "-30d")
    db.execute(
        "INSERT INTO profile (user_id, account_status, is_private, user_role, created_at, updated_at) "
        "VALUES (?,?,?,?,?,?)",
        (uid,
         random.choices(["active", "suspended", "pending"], [90, 5, 5])[0],
         int(random.random() < PRIVATE_RATIO),  # SQLite stores booleans as 0/1
         random.choices(["user", "moderator", "admin"], [95, 4, 1])[0],
         created, fake.date_between(created, "today")))
    pwd = hashlib.sha256(fake.password().encode()).hexdigest()
    db.execute("INSERT INTO login_credentials VALUES (?,?,?,?)",
        (uid, fake.email(), pwd, fake.phone_number()))

db.commit()
db.close()