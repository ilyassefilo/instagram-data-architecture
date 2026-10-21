
import sqlite3
import random
import hashlib
from faker import Faker
from datetime import date

# Generate fake data in English
fake = Faker("en_US")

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

    # Generate a user
    cur = db.execute(
        """
        INSERT INTO users
        (username, bio, profile_picture_url)
        VALUES (?, ?, ?)
        """,
        (
            fake.unique.user_name(),
            fake.paragraph(nb_sentences=2),
            f"https://i.pravatar.cc/150?u={fake.uuid4()}"
        )
    )

    uid = cur.lastrowid

    # Generate profile information
    created = fake.date_between(
        start_date="-3y",
        end_date="-30d"
    )

    updated = fake.date_between(
        start_date=created,
        end_date="today"
    )

    db.execute(
        """
        INSERT INTO profile
        (user_id, account_status, is_private, user_role,
         created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            uid,
            random.choices(
                ["active", "suspended", "pending"],
                weights=[90, 5, 5]
            )[0],
            int(random.random() < PRIVATE_RATIO),
            random.choices(
                ["user", "moderator", "admin"],
                weights=[95, 4, 1]
            )[0],
            created,
            updated
        )
    )

    # Generate login credentials
    pwd = hashlib.sha256(
        fake.password().encode("utf-8")
    ).hexdigest()

    db.execute(
        """
        INSERT INTO login_credentials
        (user_id, email, password, phone_number)
        VALUES (?, ?, ?, ?)
        """,
        (
            uid,
            fake.unique.email(),
            pwd,
            fake.phone_number()
        )
    )

db.commit()

# Display a sample of generated data
print("Database created successfully!")
print(f"Number of users: {N}")

rows = db.execute("""
    SELECT users.id, users.username, users.bio,
           login_credentials.email, profile.is_private
    FROM users
    JOIN profile ON users.id = profile.user_id
    JOIN login_credentials
        ON users.id = login_credentials.user_id
    LIMIT 5
""").fetchall()

for row in rows:
    print(row)

db.close()

