"""
Génère avec Faker les données absentes du dataset Hugging Face, selon le schéma :

  POSTS  1 --- 0..N  COMMENTS
  POSTS  1 --- 1..N  MEDIA_ITEM   (collection séparée "media_items")
  USERS  1 --- 0..N  FOLLOWS      (en tant que follower et following)

Installation : pip install faker pymongo
Le script est idempotent : on peut le relancer sans créer de doublons.
"""

import random
from datetime import datetime, timezone

from faker import Faker
from pymongo import MongoClient, UpdateOne, ASCENDING

# ============================================================
# 1. CONFIGURATION
# ============================================================

DATASET_ID = "kkcosmos/instagram-images-with-captions"

MONGO_URI = "mongodb://localhost:27018/"
DATABASE_NAME = "instagram_db"

# IDs des utilisateurs existants dans PostgreSQL (users.user_id)
USER_IDS = [str(i) for i in range(1, 21)]  # "1" ... "20"

MAX_COMMENTS_PER_POST = 5
NUMBER_OF_FOLLOWS = 60
PENDING_RATIO = 0.2

POST_TYPE_WEIGHTS = {"image": 0.6, "carousel": 0.25, "reel": 0.15}

SEED = 42
fake = Faker()
Faker.seed(SEED)
random.seed(SEED)


# ============================================================
# 2. OUTILS
# ============================================================

def utc(dt):
    """Les dates lues dans MongoDB sont naïves (UTC) : on les rend aware."""
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def random_date_between(start, end):
    start, end = utc(start), utc(end)
    if start >= end:
        return end
    return start + (end - start) * random.random()


# ============================================================
# 3. MEDIA_ITEM (collection séparée, liée à POSTS par post_id)
# ============================================================

def fake_image_item(post_id):
    width, height = random.choice([(1080, 1080), (1080, 1350), (1080, 566)])
    return {
        "post_id": post_id,
        "url": fake.image_url(width=width, height=height),
        "kind": "image",
        "thumbnail_url": None,
        "width": width,
        "height": height,
    }


def fake_video_item(post_id, thumbnail_url):
    return {
        "post_id": post_id,
        "url": f"https://example.com/videos/{fake.uuid4()}.mp4",
        "kind": "video",
        "thumbnail_url": thumbnail_url,
        "width": 1080,
        "height": 1920,
        "duration_seconds": round(random.uniform(5, 90), 1),  # vidéos uniquement
    }


def enrich_posts(posts, media_items):
    """
    Pour chaque post pas encore traité :
      - migre l'ancien tableau `media` embarqué (si présent) vers media_items
      - choisit un type : image / carousel / reel
      - crée les media_items fake nécessaires
      - répartit les auteurs sur plusieurs utilisateurs
      - supprime le champ `media` embarqué du post
    """
    types = list(POST_TYPE_WEIGHTS.keys())
    weights = list(POST_TYPE_WEIGHTS.values())
    done = 0

    for post in posts.find(
        {"source_dataset": DATASET_ID, "faker_enriched": {"$ne": True}}
    ):
        post_id = post["_id"]
        existing = list(media_items.find({"post_id": post_id}).sort("_id", 1))

        # Migration de l'ancien format (media embarqué dans POSTS)
        legacy = post.get("media") or []
        if not existing and legacy:
            docs = [{**m, "post_id": post_id} for m in legacy]
            media_items.insert_many(docs)   # ajoute _id aux docs
            existing = docs

        post_type = random.choices(types, weights=weights)[0]
        real_image = existing[0] if existing else None

        if post_type == "image":
            if not existing:
                media_items.insert_one(fake_image_item(post_id))

        elif post_type == "carousel":
            count = random.randint(1, 4) + (0 if existing else 1)
            media_items.insert_many(
                [fake_image_item(post_id) for _ in range(count)]
            )

        else:  # reel : une vidéo, l'image réelle devient la miniature
            thumbnail = (
                real_image["url"] if real_image
                else fake.image_url(width=1080, height=1920)
            )
            media_items.delete_many({"post_id": post_id})
            media_items.insert_one(fake_video_item(post_id, thumbnail))

        posts.update_one(
            {"_id": post_id},
            {
                "$set": {
                    "type": post_type,
                    "author_id": random.choice(USER_IDS),
                    "faker_enriched": True,
                    "updated_at": datetime.now(timezone.utc),
                },
                "$unset": {"media": ""},
            },
        )
        done += 1

    print(f"Posts enrichis : {done}")
    media_items.create_index([("post_id", ASCENDING)])


# ============================================================
# 4. COMMENTS
# ============================================================

def generate_comments(posts, comments):
    now = datetime.now(timezone.utc)
    operations = []

    for post in posts.find(
        {"source_dataset": DATASET_ID}, {"_id": 1, "created_at": 1}
    ):
        for i in range(random.randint(0, MAX_COMMENTS_PER_POST)):
            created_at = random_date_between(post["created_at"], now)
            faker_key = f"faker-{post['_id']}-{i}"

            operations.append(
                UpdateOne(
                    {"faker_key": faker_key},
                    {
                        "$setOnInsert": {
                            "post_id": post["_id"],
                            "author_id": random.choice(USER_IDS),
                            "text": fake.sentence(nb_words=random.randint(3, 15)),
                            "created_at": created_at,
                            "updated_at": created_at,
                            "faker_key": faker_key,
                        }
                    },
                    upsert=True,
                )
            )

    if operations:
        result = comments.bulk_write(operations, ordered=False)
        print(f"Commentaires insérés : {result.upserted_count}")

    comments.create_index([("post_id", ASCENDING), ("created_at", ASCENDING)])
    comments.create_index("faker_key", unique=True, sparse=True)


# ============================================================
# 5. FOLLOWS
# ============================================================

def generate_follows(follows):
    follows.create_index(
        [("follower_id", ASCENDING), ("following_id", ASCENDING)],
        unique=True,
    )

    max_possible = len(USER_IDS) * (len(USER_IDS) - 1)
    target = min(NUMBER_OF_FOLLOWS, max_possible)

    pairs = set()
    while len(pairs) < target:
        follower, following = random.sample(USER_IDS, 2)
        pairs.add((follower, following))

    now = datetime.now(timezone.utc)
    operations = []

    for follower_id, following_id in pairs:
        created_at = fake.date_time_between(
            start_date="-1y", end_date="now", tzinfo=timezone.utc
        )

        if random.random() < PENDING_RATIO:
            status = "pending"
            accepted_at = None            # vide tant que pending
        else:
            status = "accepted"
            accepted_at = random_date_between(created_at, now)

        operations.append(
            UpdateOne(
                {"follower_id": follower_id, "following_id": following_id},
                {
                    "$setOnInsert": {
                        "follower_id": follower_id,
                        "following_id": following_id,
                        "status": status,
                        "created_at": created_at,
                        "accepted_at": accepted_at,
                    }
                },
                upsert=True,
            )
        )

    result = follows.bulk_write(operations, ordered=False)
    print(f"Follows insérés : {result.upserted_count}")


# ============================================================
# 6. MAIN
# ============================================================

def main():
    client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
    try:
        client.admin.command("ping")
        print("MongoDB connection successful!")

        db = client[DATABASE_NAME]
        posts = db["posts"]
        media_items = db["media_items"]
        comments = db["comments"]
        follows = db["follows"]

        enrich_posts(posts, media_items)
        generate_comments(posts, comments)
        generate_follows(follows)

        print("\nTotal posts       :", posts.count_documents({}))
        print("Total media_items :", media_items.count_documents({}))
        print("Total comments    :", comments.count_documents({}))
        print("Total follows     :", follows.count_documents({}))
    finally:
        client.close()
        print("\nMongoDB connection closed.")


if __name__ == "__main__":
    main()