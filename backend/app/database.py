import sqlite3
from app.config import settings


def get_connection():
    conn = sqlite3.connect(settings.db_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    
    # sessions table
    conn.execute("""
        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            text TEXT NOT NULL,
            word_count INTEGER,
            citation_style TEXT DEFAULT 'auto',
            result_json TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # users table with gender and birthday
    conn.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            hashedpassword TEXT NOT NULL,
            preferred_style TEXT DEFAULT 'auto',
            gender TEXT,
            birthday TEXT,
            createdat TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # verification codes table
    conn.execute("""
        CREATE TABLE IF NOT EXISTS verificationcodes (
            email TEXT PRIMARY KEY,
            code TEXT NOT NULL,
            expiresat TIMESTAMP NOT NULL
        )
    """)

    # compatibility migrations
    try:
        conn.execute("ALTER TABLE sessions ADD COLUMN citation_style TEXT DEFAULT 'auto'")
    except Exception:
        pass

    try:
        conn.execute("ALTER TABLE sessions ADD COLUMN document_name TEXT")
    except Exception:
        pass

    try:
        conn.execute("ALTER TABLE users ADD COLUMN preferred_style TEXT DEFAULT 'auto'")
    except Exception:
        pass

    try:
        conn.execute("ALTER TABLE users ADD COLUMN gender TEXT")
    except Exception:
        pass

    try:
        conn.execute("ALTER TABLE users ADD COLUMN birthday TEXT")
    except Exception:
        pass
    
    conn.commit()
    conn.close()