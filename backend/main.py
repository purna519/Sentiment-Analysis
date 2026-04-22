from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import requests
import io
from PyPDF2 import PdfReader
import sqlite3
import hashlib
from pydantic import BaseModel
from typing import Optional
import uuid

app = FastAPI()

# Database Setup (Lightweight SQLite)
def init_db():
    conn = sqlite3.connect("users.db")
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password_hash TEXT
        )
    """)
    conn.commit()
    conn.close()

init_db()

# Models
class UserAuth(BaseModel):
    username: str
    password: str

# Helper
def hash_password(password: str):
    return hashlib.sha256(password.encode()).hexdigest()

# Enable CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- AUTH ENDPOINTS ---

@app.post("/signup")
async def signup(user: UserAuth):
    conn = sqlite3.connect("users.db")
    cursor = conn.cursor()
    try:
        cursor.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)", 
                       (user.username, hash_password(user.password)))
        conn.commit()
        return {"message": "User created successfully", "status": "success"}
    except sqlite3.IntegrityError:
        return {"message": "Username already exists", "status": "error"}
    finally:
        conn.close()

@app.post("/login")
async def login(user: UserAuth):
    conn = sqlite3.connect("users.db")
    cursor = conn.cursor()
    cursor.execute("SELECT password_hash FROM users WHERE username = ?", (user.username,))
    row = cursor.fetchone()
    conn.close()

    if row and row[0] == hash_password(user.password):
        # Return a simple token (mock token for this lightweight version)
        token = str(uuid.uuid4())
        return {"message": "Login successful", "status": "success", "token": token, "username": user.username}
    
    return {"message": "Invalid credentials", "status": "error"}

# --- ANALYSIS LOGIC ---

OLLAMA_URL = "http://localhost:11434/api/generate"

# Batch sentiment function (FAST)
def analyze_batch(comments):
    if not comments:
        return []
        
    joined_comments = "\n".join(
        [f"{i+1}. {c}" for i, c in enumerate(comments)]
    )

    prompt = f"""
Classify each comment into exactly one of these categories: Happy, Neutral, Angry.

Rules:
1. Provide one result per line matching the comment number.
2. Return ONLY the sentiment words. No labels, no explanations, no chatter.
3. If unsure, default to Neutral.

Format example:
1. Happy
2. Angry
3. Neutral

Comments to classify:
{joined_comments}
"""

    try:
        response = requests.post(OLLAMA_URL, json={
            "model": "phi3",
            "prompt": prompt,
            "stream": False,
            "options": {
                "num_predict": 500,
                "temperature": 0.1 # Keep it predictable
            }
        }, timeout=120) # Increased timeout for local CPU processing
        
        if response.status_code != 200:
            print(f"Ollama returned error: {response.status_code}")
            return ["Error"] * len(comments)

        output_text = response.json().get("response", "").strip()
        print(f"\n--- DEBUG: Ollama Raw Response ---\n{output_text}\n----------------------------------\n")
        
        lines = output_text.split("\n")
        sentiments = []
        
        # Robust parsing: Search for keywords in each line
        for line in lines:
            line_upper = line.upper()
            if "HAPPY" in line_upper:
                sentiments.append("Happy")
            elif "ANGRY" in line_upper:
                sentiments.append("Angry")
            elif "NEUTRAL" in line_upper:
                sentiments.append("Neutral")

        # Fallback: if parsing failed to find enough sentiments, pad with Neutral
        if not sentiments:
            print("WARNING: No sentiments parsed from AI response.")
            return ["Neutral"] * len(comments)
            
        while len(sentiments) < len(comments):
            sentiments.append("Neutral")
            
        return sentiments[:len(comments)]
    except Exception as e:
        print(f"Error calling Ollama: {e}")
        return ["Error"] * len(comments)


# CSV Upload
@app.post("/upload-csv")
async def upload_csv(file: UploadFile = File(...)):
    content = await file.read()
    df = pd.read_csv(io.StringIO(content.decode("utf-8")))

    comments = [str(row.iloc[1]) for _, row in df.iterrows()]
    sentiments = analyze_batch(comments)

    results = []
    for i, row in df.iterrows():
        results.append({
            "id": int(row.iloc[0]),
            "comment": comments[i],
            "sentiment": sentiments[i] if i < len(sentiments) else "Neutral"
        })

    return results


# PDF Upload
@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    content = await file.read()
    pdf = PdfReader(io.BytesIO(content))

    comments = []

    for page in pdf.pages:
        text = page.extract_text()
        if text:
            lines = text.split("\n")
            comments.extend(lines)

    # Remove empty lines
    comments = [c.strip() for c in comments if c.strip()]

    if not comments:
        return []

    sentiments = analyze_batch(comments)

    results = []
    for i, comment in enumerate(comments):
        results.append({
            "id": i + 1,
            "comment": comment,
            "sentiment": sentiments[i] if i < len(sentiments) else "Neutral"
        })

    return results

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
