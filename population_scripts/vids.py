import os
from datetime import datetime
from pymongo import MongoClient
from bson import ObjectId
from faker import Faker

# --- CONFIGURATION ---
MONGO_URI = "mongodb://localhost:27017/" 
DB_NAME = "instagram_db"          
COLLECTION_NAME = "posts"               
LOCAL_VIDEO_FOLDER = r"C:\Users\lenovo\Desktop\data"    

fake = Faker()

def get_video_paths(folder_path):
    """Scans the local folder for supported video formats."""
    video_extensions = ('.mp4', '.mov', '.avi', '.mkv', '.webm', '.m4v')
    video_paths = []
    
    if not os.path.exists(folder_path):
        print(f"[-] Directory '{folder_path}' does not exist. Creating it now...")
        os.makedirs(folder_path, exist_ok=True)
        return video_paths

    for root, _, files in os.walk(folder_path):
        for file in files:
            if file.lower().endswith(video_extensions):
                full_path = os.path.abspath(os.path.join(root, file))
                video_paths.append(full_path)
                
    return video_paths

def generate_mock_posts_with_videos():
    client = MongoClient(MONGO_URI)
    db = client[DB_NAME]
    collection = db[COLLECTION_NAME]

    video_files = get_video_paths(LOCAL_VIDEO_FOLDER)
    
    if not video_files:
        print(f"[-] No video files found in '{LOCAL_VIDEO_FOLDER}'. Please add some videos and re-run.")
        return

    print(f"[+] Found {len(video_files)} local video(s). Generating MongoDB documents...")

    documents_to_insert = []

    for video_path in video_files:
        media_item = {
            "url": video_path,                
            "kind": "video",                  
            "thumbnail_url": fake.image_url(), 
            "width": 1920,                     
            "height": 1080,                    
            "duration_seconds": fake.random_int(min=5, max=180) 
        }

        post_document = {
            "_id": ObjectId(),
            "author_id": str(ObjectId()),    
            "type": "reel",                 
            "caption": fake.sentence(nb_words=10),
            "media": [media_item],         
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow()
        }

        documents_to_insert.append(post_document)

    if documents_to_insert:
        result = collection.insert_many(documents_to_insert)
        print(f"[✔] Successfully inserted {len(result.inserted_ids)} post documents with embedded video media items into MongoDB!")

if __name__ == "__main__":
    generate_mock_posts_with_videos()