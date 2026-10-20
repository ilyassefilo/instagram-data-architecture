import os
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

from datasets import load_dataset
from datetime import datetime
import uuid
from pymongo import MongoClient

print("--- 1. Connexion à MongoDB en cours... ---")
client = MongoClient("mongodb://localhost:27017/")
db = client["instagram_db"]
collection = db["posts"]
print("--- Connexion MongoDB réussie ! ---")

print("--- 2. Chargement du dataset (AG News officiel) ---")
# On utilise fancyzhx/ag_news pour éviter l'erreur de chemin
ds = load_dataset("fancyzhx/ag_news", streaming=True)
print("--- Dataset initialisé ---")

print("--- 3. Récupération des 5 premiers éléments... ---")
ds_limite = ds['train'].take(5)

documents_a_inserer = []
for i, example in enumerate(ds_limite):
    print(f"Traitement de l'élément {i+1}...")
    
    text_content = example.get('text', '')
    
    doc = {
        "_id": str(uuid.uuid4()),
        "author_id": "system_user",
        "type": "image",
        "caption": text_content,  
        "media": [], 
        "created_at": datetime.utcnow().isoformat(),
        "updated_at": datetime.utcnow().isoformat()
    }
    documents_a_inserer.append(doc)

print("--- 4. Insertion dans MongoDB... ---")
if documents_a_inserer:
    resultat = collection.insert_many(documents_a_inserer)
    print(f"Succès ! {len(resultat.inserted_ids)} documents ont été insérés.")

print("\nExemple de document dans MongoDB :")
print(collection.find_one())