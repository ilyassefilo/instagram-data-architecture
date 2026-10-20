import os
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

import sys
import uuid
from itertools import islice
from datetime import datetime, timezone

from pymongo import MongoClient
from pymongo.errors import ServerSelectionTimeoutError

REPO_ID = "kkcosmos/instagram-images-with-captions"
N_ITEMS = 2          # limité à 2 posts
CAPTION_KEYS = ("caption", "text")


def get_captions_streaming(n):
    from datasets import load_dataset
    ds = load_dataset(REPO_ID, split="train", streaming=True)
    captions = []
    for example in islice(ds, n):
        captions.append(next((example[k] for k in CAPTION_KEYS if example.get(k)), ""))
    return captions


def get_captions_parquet(n):
    import pyarrow.parquet as pq
    from huggingface_hub import list_repo_files, hf_hub_download

    files = [f for f in list_repo_files(REPO_ID, repo_type="dataset") if f.endswith(".parquet")]
    if not files:
        raise RuntimeError("Aucun fichier parquet trouvé dans le dataset.")

    path = hf_hub_download(REPO_ID, files[0], repo_type="dataset")
    pf = pq.ParquetFile(path)
    col = next((c for c in CAPTION_KEYS if c in pf.schema_arrow.names), None)
    if col is None:
        raise RuntimeError(f"Colonne caption introuvable. Colonnes : {pf.schema_arrow.names}")

    captions = []
    for batch in pf.iter_batches(batch_size=n, columns=[col]):
        captions.extend(batch.column(col).to_pylist())
        if len(captions) >= n:
            break
    return captions[:n]


# 1. Connexion MongoDB
print("--- 1. Connexion à MongoDB... ---")
client = MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=3000)
try:
    client.admin.command("ping")
except ServerSelectionTimeoutError:
    sys.exit("MongoDB inaccessible. Vérifie que le service tourne sur localhost:27017.")
collection = client["instagram_db"]["posts"]
print("--- Connexion MongoDB réussie ---")

# 2. Récupération des données Hugging Face
print("--- 2. Récupération des données Hugging Face... ---")
captions = None
for name, method in (("streaming", get_captions_streaming), ("parquet", get_captions_parquet)):
    try:
        print(f"Méthode : {name}")
        captions = method(N_ITEMS)
        if captions:
            print(f"{len(captions)} éléments récupérés via {name}.")
            break
    except Exception as e:
        print(f"Échec ({name}) : {type(e).__name__}: {e}")

if not captions:
    sys.exit("Impossible de récupérer les données Hugging Face. Aucune insertion effectuée.")

captions = captions[:N_ITEMS]   # sécurité : jamais plus de 2

# 3. Construction des documents
print("--- 3. Construction des documents... ---")
now = datetime.now(timezone.utc).isoformat()
documents = [
    {
        "_id": str(uuid.uuid4()),
        "author_id": "system_user",
        "type": "image",
        "caption": caption,
        "media": [],
        "created_at": now,
        "updated_at": now,
    }
    for caption in captions
]

# 4. Insertion
print("--- 4. Insertion dans MongoDB... ---")
result = collection.insert_many(documents)
print(f"Succès ! {len(result.inserted_ids)} documents insérés.")

print("\nExemple de document :")
print(collection.find_one())