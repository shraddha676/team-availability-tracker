"""Team Availability Tracker: Flask REST API backed by SQLite."""

import os
import sqlite3
from contextlib import closing
from pathlib import Path

from flask import Flask, g, jsonify, render_template, request
from werkzeug.exceptions import HTTPException

BASE_DIR = Path(__file__).resolve().parent
DATABASE = Path(os.environ.get("DATABASE_PATH", BASE_DIR / "database.db"))

SAMPLE_MEMBERS = [
    ("Aisha Sharma", "UI/UX Designer", 1),
    ("Rahul Verma", "Frontend Developer", 1),
    ("Priya Patel", "Backend Developer", 0),
    ("Arjun Mehta", "Full Stack Developer", 1),
    ("Neha Singh", "Project Manager", 1),
    ("Rohan Shah", "Python Developer", 0),
    ("Sneha Joshi", "Graphic Designer", 1),
    ("Karan Gupta", "Database Administrator", 0),
]

app = Flask(__name__)
app.json.sort_keys = False


def init_db():
    """Create and seed the table once. Existing data is never touched."""
    with closing(sqlite3.connect(DATABASE)) as conn, conn:
        exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'members'"
        ).fetchone()
        if exists:
            return
        conn.execute(
            """
            CREATE TABLE members (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                available BOOLEAN NOT NULL CHECK (available IN (0, 1))
            )
            """
        )
        conn.executemany(
            "INSERT INTO members (name, role, available) VALUES (?, ?, ?)",
            SAMPLE_MEMBERS,
        )


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def to_dict(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "role": row["role"],
        "available": bool(row["available"]),
    }


def error(message, status):
    return jsonify({"error": message}), status


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/members")
def list_members():
    rows = get_db().execute(
        "SELECT id, name, role, available FROM members ORDER BY id"
    ).fetchall()
    return jsonify([to_dict(row) for row in rows])


@app.patch("/members/<member_id>")
def update_member(member_id):
    # The length limit keeps the value inside SQLite's 64-bit integer range.
    valid_id = member_id.isascii() and member_id.isdigit() and len(member_id) <= 18
    if not valid_id or int(member_id) < 1:
        return error("Member ID must be a positive integer.", 400)

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return error("Request body must be a JSON object.", 400)
    if not isinstance(payload.get("available"), bool):
        return error("'available' is required and must be true or false.", 400)

    db = get_db()
    with db:  # commits on success, rolls back on error
        db.execute(
            "UPDATE members SET available = ? WHERE id = ?",
            (int(payload["available"]), int(member_id)),
        )
    row = db.execute(
        "SELECT id, name, role, available FROM members WHERE id = ?",
        (int(member_id),),
    ).fetchone()
    if row is None:
        return error("Member not found.", 404)
    return jsonify(to_dict(row))


@app.errorhandler(HTTPException)
def handle_http_error(exc):
    return error(exc.description, exc.code)


@app.errorhandler(sqlite3.Error)
def handle_database_error(exc):
    app.logger.error("Database error: %s", exc)
    return error("The database could not complete the request.", 500)


init_db()

if __name__ == "__main__":
    # Cloud hosts (e.g. Render) inject PORT and expect binding on all interfaces.
    port_env = os.environ.get("PORT")
    host = "0.0.0.0" if port_env else "127.0.0.1"
    app.run(host=host, port=int(port_env or 5000))
