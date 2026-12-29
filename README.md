# Team Availability Tracker

A responsive dashboard for seeing and changing who on a team is available. The frontend talks to a Flask REST API, and every change is saved in SQLite.

## Live demo

<https://shraddha676.github.io/team-availability-tracker/>

GitHub Pages cannot run Python, so this demo uses the same frontend but saves changes in your browser. Run the project locally to use the Flask API and SQLite database.

## Features

- Eight sample team members, each with an avatar, role, status badge and toggle
- Live totals for all, available and unavailable members
- Cards change only after the server confirms the update
- Failed updates restore the previous state and show an error notification
- A member's toggle is locked while its update is being saved
- Search by name, filter by availability, result count and empty state
- Loading indicators, success notifications and a server connection indicator
- Changes made in other tabs appear within about 15 seconds
- Layouts for desktop, tablet and mobile

## Technologies used

| Part | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Python, Flask |
| Database | SQLite |
| API | REST with JSON |

## Screenshots

### Desktop

![Dashboard on desktop](static/images/desktop.png)

### Mobile

<img src="static/images/mobile.png" alt="Dashboard on a phone" width="320">

## Installation

You need [Python 3.9 or newer](https://www.python.org/downloads/) and Git.

```bash
git clone https://github.com/shraddha676/team-availability-tracker.git
cd team-availability-tracker
python -m venv .venv
```

Activate the virtual environment:

```bash
# Windows PowerShell
.\.venv\Scripts\Activate.ps1

# macOS or Linux
source .venv/bin/activate
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

## Run the application

```bash
python app.py
```

Open <http://127.0.0.1:5000>. Press `Ctrl+C` in the terminal to stop the server.

## Deploying to Render (live demo)

This project includes a Render blueprint (`render.yaml`) with a free web service in the Singapore region. Alternatively, create a web service manually from this repository with:

- **Build command:** `pip install -r requirements.txt`
- **Start command:** `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 120`
- **Environment variable:** `DATABASE_PATH=/tmp/database.db`

On the free plan the service sleeps after inactivity and wakes on the next visit (this can take ~50 seconds). The SQLite file is stored in `/tmp`, so saved availability lasts for the life of the service instance and resets to the 8 sample members after a redeploy or restart.

## API documentation

### `GET /members`

Returns every member.

```bash
curl http://127.0.0.1:5000/members
```

```json
[
  {
    "id": 1,
    "name": "Aisha Sharma",
    "role": "UI/UX Designer",
    "available": true
  }
]
```

The example is shortened to one member.

### `PATCH /members/<id>`

Changes one member's availability and returns the updated member.

```bash
curl -X PATCH http://127.0.0.1:5000/members/1 -H "Content-Type: application/json" -d '{"available": false}'
```

In Windows PowerShell:

```powershell
Invoke-RestMethod -Method Patch -Uri http://127.0.0.1:5000/members/1 -ContentType "application/json" -Body '{"available": false}'
```

```json
{
  "id": 1,
  "name": "Aisha Sharma",
  "role": "UI/UX Designer",
  "available": false
}
```

Errors are returned as JSON, for example `{"error": "Member not found."}`.

| Status | Meaning |
| --- | --- |
| `200` | Availability updated |
| `400` | Invalid member ID, or `available` is missing or not `true`/`false` |
| `404` | Member not found |
| `500` | Database error |

## Database

`database.db` is created with eight sample members the first time the app runs. Restarting the server keeps all saved changes. To return to the sample data, stop the server, delete `database.db` and start the app again.

The `members` table:

| Column | Type |
| --- | --- |
| `id` | `INTEGER PRIMARY KEY` |
| `name` | `TEXT NOT NULL` |
| `role` | `TEXT NOT NULL` |
| `available` | `BOOLEAN NOT NULL` |

The database file is listed in `.gitignore`, so local changes are not committed.

## Project structure

```text
team-availability-tracker/
├── app.py
├── database.db          (created on first run)
├── requirements.txt
├── README.md
├── templates/
│   └── index.html
└── static/
    ├── css/
    │   └── style.css
    ├── js/
    │   └── script.js
    └── images/
        ├── team-icon.svg
        ├── desktop.png
        └── mobile.png
```
