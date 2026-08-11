import json
from app.database import get_connection


def save_session(session_id: str, text: str, word_count: int, citation_style: str = "auto", document_name: str = None):
    conn = get_connection()

    conn.execute(
        "INSERT OR REPLACE INTO sessions (id, text, word_count, citation_style, document_name) VALUES (?, ?, ?, ?, ?)",
        (session_id, text, word_count, citation_style, document_name),
    )
    
    conn.execute(
        """
        DELETE FROM sessions 
        WHERE id NOT IN (
            SELECT id FROM sessions 
            ORDER BY created_at DESC 
            LIMIT 100
        )
        """
    )
    
    conn.commit()
    conn.close()


def get_session_text(session_id: str) -> str | None:
    conn = get_connection()
    row = conn.execute("SELECT text FROM sessions WHERE id = ?", (session_id,)).fetchone()
    conn.close()
    return row["text"] if row else None


def get_session_citation_style(session_id: str) -> str:
    conn = get_connection()
    row = conn.execute("SELECT citation_style FROM sessions WHERE id = ?", (session_id,)).fetchone()
    conn.close()
    return row["citation_style"] if row and row["citation_style"] else "auto"


def save_result(session_id: str, result: dict):
    conn = get_connection()
    conn.execute(
        "UPDATE sessions SET result_json = ? WHERE id = ?",
        (json.dumps(result), session_id),
    )
    conn.commit()
    conn.close()


def get_all_sessions(limit: int = 50, offset: int = 0) -> list[dict]:
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT id, word_count, citation_style, document_name,
               (result_json IS NOT NULL) AS has_result,
               created_at
        FROM sessions
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
        """,
        (limit, offset),
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


def count_sessions() -> int:
    conn = get_connection()
    row = conn.execute("SELECT COUNT(*) AS n FROM sessions").fetchone()
    conn.close()
    return row["n"]


def delete_session(session_id: str) -> bool:
    conn = get_connection()
    cursor = conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
    conn.commit()
    deleted = cursor.rowcount > 0
    conn.close()
    return deleted


def get_result(session_id: str) -> dict | None:
    conn = get_connection()
    row = conn.execute("SELECT result_json FROM sessions WHERE id = ?", (session_id,)).fetchone()
    conn.close()
    if row and row["result_json"]:
        return json.loads(row["result_json"])
    return None