#Souad

import sqlite3, random, hashlib
from faker import Faker

fake = Faker("fr_FR")
N = 1000

db = sqlite3.connect("fake_app.db")
db.executescript("""
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE,
  bio TEXT,
  profile_picture_url TEXT
);
CREATE TABLE profile (
  user_id INTEGER REFERENCES users(id),
  account_status TEXT DEFAULT 'active',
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
    db.execute("INSERT INTO profile VALUES (?,?,?,?,?)",
        (uid, random.choices(["active","suspended","pending"], [90,5,5])[0],
         random.choices(["user","moderator","admin"], [95,4,1])[0],
         created, fake.date_between(created, "today")))
    pwd = hashlib.sha256(fake.password().encode()).hexdigest()
    db.execute("INSERT INTO login_credentials VALUES (?,?,?,?)",
        (uid, fake.email(), pwd, fake.phone_number()))

db.commit()