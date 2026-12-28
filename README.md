# SwapShelf

SwapShelf is a campus book exchange platform where college students can list books they no longer need and request books listed by other students.

---

## Features

- **Browse & Search Books (`index.html`)**: View all available books with covers, condition badges, and owner usernames. Search by title or author in real time.
- **Student Accounts**: Register, log in, and log out using token-based authentication.
- **Manage Listings (`my-books.html`)**: List books (title, author, condition, optional cover URL), remove your available listings, and review incoming swap requests.
- **Request Workflow (`requests.html`)**:
  - Request books from other students (cannot request your own book or duplicate pending requests).
  - Owners can **Accept** or **Decline** incoming requests.
  - Accepting one request atomically reserves the book and automatically declines all other pending requests for that book.
  - Owners can mark accepted exchanges as **Completed** (updating the book status to `exchanged`).
  - Requesters can **Withdraw** pending requests (withdrawal is blocked once accepted).

---

## Technology Stack

- **Frontend**: HTML, CSS, Vanilla JavaScript
- **Backend**: Python, Django, Django REST Framework
- **Database**: PostgreSQL (Neon in production; SQLite fallback available for quick local testing)
- **Deployment**: Vercel (Frontend) + Railway (Backend) + Neon (Database)
- **Version Control**: Git & GitHub

---

## Project Structure

```text
swapshelf/
  frontend/
    index.html
    my-books.html
    requests.html
    styles.css
    api.js
    main.js
    my-books.js
    requests.js
    sample.js
    assets/
    vercel.json
  backend/
    manage.py
    requirements.txt
    .env.example
    Procfile
    railway.json
    config/
      settings/
        base.py
        development.py
        production.py
      urls.py
      wsgi.py
      asgi.py
    accounts/
    books/
    requests/
    tests/
  README.md
  .gitignore
```

---

## Prerequisites

- **Python 3.11+** (tested with Python 3.13)
- **Git**
- **PostgreSQL** (optional locally — you can use a Neon cloud PostgreSQL database or the built-in SQLite fallback for local development)

---

## Local Setup (Windows PowerShell)

### 1. Clone the repository

```powershell
git clone https://github.com/sherry869/swapshelf.git
cd swapshelf
```

### 2. Create and activate the Python virtual environment

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

> If PowerShell blocks script execution, run:
> `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`

### 3. Install backend dependencies

```powershell
pip install -r requirements.txt
```

### 4. Configure environment variables

Copy `.env.example` to `.env` inside `backend/`:

```powershell
Copy-Item .env.example .env
```

Open `backend\.env` and update:
- `DJANGO_SECRET_KEY`: Generate a local key with:
  ```powershell
  python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
  ```
- `DATABASE_URL`: Paste your local PostgreSQL or Neon PostgreSQL URL (or leave it as the placeholder/blank to use `db.sqlite3` locally).

### 5. Run database migrations

```powershell
python manage.py migrate
```

### 6. (Optional) Create an admin superuser

```powershell
python manage.py createsuperuser
```

### 7. Start the Django backend server

```powershell
python manage.py runserver
```

The API will be available at `http://127.0.0.1:8000/api/`.

### 8. Open the frontend

Open a **second** PowerShell terminal in the project root (`swapshelf/`) and run:

```powershell
cd frontend
python -m http.server 5500
```

Then open **http://localhost:5500** in your browser.

---

## Running Automated Tests

From `backend/` (with `.venv` activated):

```powershell
python manage.py test tests
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register/` | Register a new student account |
| `POST` | `/api/auth/login/` | Log in and receive an auth token |
| `POST` | `/api/auth/logout/` | Log out and invalidate the token |
| `GET` | `/api/auth/me/` | Get current logged-in student |
| `GET` | `/api/books/` | List all available books (`?search=` supported) |
| `POST` | `/api/books/` | Create a new book listing (authenticated) |
| `GET` | `/api/books/mine/` | List books owned by the logged-in student |
| `DELETE` | `/api/books/<id>/` | Delete an available book you own |
| `GET` | `/api/requests/` | List sent & received requests (`?role=sent` or `?role=received`) |
| `POST` | `/api/requests/` | Request a book using `{"book_id": <id>}` |
| `POST` | `/api/requests/<id>/accept/` | Owner accepts request (reserves book, declines others) |
| `POST` | `/api/requests/<id>/decline/` | Owner declines a pending request |
| `POST` | `/api/requests/<id>/complete/` | Owner marks accepted exchange as completed |
| `DELETE` | `/api/requests/<id>/` | Requester withdraws a pending request |

---

## Deployment Guide (Neon + Railway + Vercel)

### 1. Neon (PostgreSQL Database — Free Tier)
1. Go to [neon.tech](https://neon.tech) and create a free account.
2. Click **Create Project**, name it `swapshelf`, and choose a region close to you.
3. Copy the **Connection String** (looks like `postgresql://user:password@ep-xxx.neon.tech/neondb?sslmode=require`).
4. **Secret?** YES — never commit this to GitHub.

### 2. Railway (Django Backend — Free Trial / Hobby Plan)
1. Go to [railway.app](https://railway.app) and sign in with GitHub.
2. Click **New Project** -> **Deploy from GitHub repo** -> select `sherry869/swapshelf`.
3. In the service **Settings**, set **Root Directory** to `backend`.
4. Under **Variables**, add:
   - `DJANGO_SECRET_KEY` = (a new random secret key) — **Secret: YES**
   - `DEBUG` = `False`
   - `DJANGO_SETTINGS_MODULE` = `config.settings.production`
   - `DATABASE_URL` = (your Neon connection string) — **Secret: YES**
   - `ALLOWED_HOSTS` = `YOUR_RAILWAY_DOMAIN.up.railway.app`
   - `CORS_ALLOWED_ORIGINS` = `https://YOUR_VERCEL_DOMAIN.vercel.app`
   - `CSRF_TRUSTED_ORIGINS` = `https://YOUR_VERCEL_DOMAIN.vercel.app`
5. Generate a public domain under **Settings -> Networking -> Generate Domain** (e.g., `swapshelf-api.up.railway.app`).

### 3. Vercel (Frontend — Free Hobby Tier)
1. Update `frontend/vercel.json` and replace `YOUR_RAILWAY_BACKEND_URL` with your actual Railway domain (e.g., `swapshelf-api.up.railway.app`).
2. Commit and push to GitHub.
3. Go to [vercel.com](https://vercel.com), sign in with GitHub, and click **Add New Project**.
4. Import `sherry869/swapshelf` and set **Root Directory** to `frontend`.
5. Click **Deploy**. Copy your `.vercel.app` URL and add it to `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` in Railway.
