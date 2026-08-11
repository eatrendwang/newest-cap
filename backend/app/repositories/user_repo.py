from app.database import get_connection


def getuserbyid(user_id: str) -> dict | None:
    conn = get_connection()
    dbrow = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if dbrow:
        return dict(dbrow)
    return None


def getuserbyemail(email: str) -> dict | None:
    conn = get_connection()
    dbrow = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    conn.close()
    if dbrow:
        return dict(dbrow)
    return None


def getuserbyusername(username: str) -> dict | None:
    conn = get_connection()
    dbrow = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()
    if dbrow:
        return dict(dbrow)
    return None


def createuser(userid: str, username: str, email: str, hashedpassword: str):
    conn = get_connection()
    conn.execute(
        "INSERT INTO users (id, username, email, hashedpassword, preferred_style) VALUES (?, ?, ?, ?, 'auto')",
        (userid, username, email, hashedpassword)
    )
    conn.commit()
    conn.close()


def updateuserpassword(email: str, hashedpassword: str):
    conn = get_connection()
    conn.execute(
        "UPDATE users SET hashedpassword = ? WHERE email = ?",
        (hashedpassword, email)
    )
    conn.commit()
    conn.close()


def updateuserprofile(user_id: str, username: str, preferred_style: str, gender: str | None, birthday: str | None):
    conn = get_connection()
    conn.execute(
        "UPDATE users SET username = ?, preferred_style = ?, gender = ?, birthday = ? WHERE id = ?",
        (username, preferred_style, gender, birthday, user_id)
    )
    conn.commit()
    conn.close()


def saveverifycode(email: str, code: str, expiresat: str):
    conn = get_connection()
    conn.execute(
        "INSERT OR REPLACE INTO verificationcodes (email, code, expiresat) VALUES (?, ?, ?)",
        (email, code, expiresat)
    )
    conn.commit()
    conn.close()


def getverifycode(email: str) -> dict | None:
    conn = get_connection()
    dbrow = conn.execute("SELECT * FROM verificationcodes WHERE email = ?", (email,)).fetchone()
    conn.close()
    if dbrow:
        return dict(dbrow)
    return None