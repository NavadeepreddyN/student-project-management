# KLU ProjectHub — Student Project Management System

An industry-grade, matte dark-theme Student Project Management System built exclusively with:

- **Frontend:** React.js, HTML5, CSS3, JavaScript (ES6+) — zero neon colors, zero UI/CSS frameworks
- **Backend:** Django 5 + Django REST Framework + SimpleJWT
- **Database:** PostgreSQL (`psycopg2-binary`)

---

## Key Features & Institutional Policies

1. **Strict `@kluniversity.in` Authentication**
   - Only official `@kluniversity.in` email addresses are permitted on both frontend and backend.
   - All external domains (`gmail.com`, `yahoo.com`, `outlook.com`, etc.) are rejected with clear validation errors.
2. **Role-Specific University IDs**
   - **Student ID:** Exactly **10 numeric digits** (e.g., `2200030123`).
   - **Faculty ID:** Exactly **4 numeric digits** (e.g., `1042`).
3. **Real-Time Password Strength Meter**
   - Evaluates score (`0–100`), level (`Very Weak` → `Strong`), and 6-point checklist (length 8+/12+, uppercase, lowercase, number, symbol, no spaces) during registration and password changes.
   - Enforced server-side in Django validators as well.
4. **Student Dashboard**
   - Overview KPIs, performance trend SVG chart, 5-criteria rubric mastery bars, upcoming deadlines, recent faculty feedback, and activity feed.
   - **My Projects:** Filterable card grid, interactive milestones checklist, objectives, and student–faculty discussion thread.
   - **GitHub Submissions:** Upload versioned GitHub repository URLs (strictly validated), branches, commit hashes, live demos, and summaries.
   - **Performance Ledger:** Complete rubric breakdown (`Code Quality`, `Architecture`, `Documentation`, `Innovation`, `Timeliness`), percentage, and letter grade (`O`, `A+`, `A`, `B+`, `B`, `C`, `F`).
   - **Profile & Security:** Full academic dossier, assigned Faculty Advisor card, editable details, and password updater with strength meter.
5. **Faculty (Teacher) Dashboard**
   - Cohort KPIs, assignment status donut chart, grade distribution chart, rubric averages, top performers, and pending review queue.
   - **Students Monitor:** Searchable/filterable roster by department and year. Click any student to open the **360° Student Monitor Drawer** containing every project, milestone, GitHub repo, grade, chart, and activity log for that student.
   - **Assign Projects:** Create projects with custom milestones, priorities, deadlines, and tech stacks — assign to individual students or the entire cohort.
   - **Review Queue & Rubric Evaluator:** Inspect submitted GitHub repositories, score across 5 criteria (0–20 each) with live total/grade calculation, Approve or Request Revision, and publish feedback directly to the student dashboard.
   - **Announcements:** Broadcast prioritized notices to all students or specific departments.

---

## Setup Instructions

### 1. PostgreSQL Database
Ensure your PostgreSQL service is running (e.g., PostgreSQL 16/17/18 on port `5432`), then create the database:

```bash
psql -U postgres -f setup-postgres.sql
```

Update `backend/.env` if your PostgreSQL username, password, host, or port differs from the defaults:

```env
POSTGRES_DB=klu_project_portal
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
```

### 2. Django Backend
```bash
cd backend
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data
python manage.py runserver 127.0.0.1:8000
```

### 3. React Frontend
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser. (You can also use `start-backend.bat` and `start-frontend.bat` on Windows.)

---

## Seeded Demo Accounts (after `python manage.py seed_data`)

| Role | Email | University ID | Password |
| :--- | :--- | :--- | :--- |
| **Faculty** | `dr.ramesh@kluniversity.in` | `1042` (4 digits) | `Faculty@2026!` |
| **Faculty** | `dr.lakshmi@kluniversity.in` | `1087` (4 digits) | `Faculty@2026!` |
| **Student** | `arjun.reddy@kluniversity.in` | `2200030123` (10 digits) | `Student@2026!` |
| **Student** | `ananya.sharma@kluniversity.in` | `2200030248` (10 digits) | `Student@2026!` |
| **Student** | `karthik.varma@kluniversity.in` | `2200030391` (10 digits) | `Student@2026!` |

---

## API Overview

| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register/` | Public (`@kluniversity.in` + 10d/4d ID + strong password) |
| `POST` | `/api/auth/login/` | Public (email or university ID) |
| `POST` | `/api/auth/refresh/` | Public (JWT refresh) |
| `POST` | `/api/auth/logout/` | Authenticated |
| `GET/PATCH` | `/api/auth/me/` | Authenticated |
| `POST` | `/api/auth/change-password/` | Authenticated |
| `POST` | `/api/auth/password-strength/` | Public |
| `GET` | `/api/student/dashboard/` | Student |
| `GET` | `/api/student/assignments/` | Student |
| `POST` | `/api/assignments/<id>/milestones/<mid>/toggle/` | Student |
| `POST` | `/api/assignments/<id>/submit/` | Student (GitHub URL submission) |
| `POST` | `/api/assignments/<id>/comments/` | Student / Faculty |
| `GET` | `/api/teacher/dashboard/` | Faculty |
| `GET` | `/api/teacher/students/` | Faculty |
| `GET` | `/api/teacher/students/<id>/` | Faculty (360° monitor) |
| `GET/POST` | `/api/teacher/projects/` | Faculty |
| `POST` | `/api/teacher/projects/<id>/assign/` | Faculty |
| `DELETE` | `/api/teacher/projects/<id>/` | Faculty |
| `GET` | `/api/teacher/submissions/` | Faculty |
| `POST` | `/api/teacher/submissions/<id>/evaluate/` | Faculty |
| `GET/POST` | `/api/announcements/` | Authenticated / Faculty |
| `GET` | `/api/notifications/` | Authenticated |
| `POST` | `/api/notifications/read-all/` | Authenticated |
