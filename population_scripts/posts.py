import os
import sys
import uuid
from datetime import datetime, timezone

os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

from datasets import load_dataset
from pymongo import MongoClient
from pymongo.errors import ServerSelectionTimeoutError

REPO_ID = "kkcosmos/instagram-images-with-captions"
N_ITEMS = 2
CAPTION_KEYS = ("caption", "text")


def main():
    print("--- Connexion à MongoDB... ---")
    with MongoClient("mongodb://admin:1234@localhost:27017/?authSource=admin", serverSelectionTimeoutMS=3000) as client:
        try:
            client.admin.command("ping")
        except ServerSelectionTimeoutError:
            sys.exit("MongoDB inaccessible. Vérifie que le service tourne sur localhost:27017.")

        collection = client["instagram_db"]["posts"]
        print("--- Connexion MongoDB réussie ---")

        print("--- Chargement des deux premiers éléments Hugging Face... ---")
        dataset = load_dataset(REPO_ID, split=f"train[:{N_ITEMS}]")
        now = datetime.now(timezone.utc).isoformat()

        documents = [
            {
                "_id": str(uuid.uuid4()),
                "author_id": "system_user",
                "type": "image",
                "caption": next(
                    (example[key] for key in CAPTION_KEYS if example.get(key)),
                    "",
                ),
                "media": [],
                "created_at": now,
                "updated_at": now,
            }
            for example in dataset
        ]

        if not documents:
            sys.exit("Le dataset ne contient aucun élément. Aucune insertion effectuée.")

        print(f"--- Insertion de {len(documents)} document(s)... ---")
        result = collection.insert_many(documents)
        print(f"Succès ! {len(result.inserted_ids)} documents insérés.")
        print("\nExemple de document inséré :")
        print(collection.find_one({"_id": result.inserted_ids[0]}))


if __name__ == "__main__":
    main()
