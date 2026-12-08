# ParkEase — Smart Car Parking System (Express + MongoDB)

Frontend: React + Vite for driver/admin; HTML / CSS / JavaScript for the landing and login pages
Backend: Node.js + Express (in `server/`)
Database: MongoDB (via Mongoose)

## 1. What you need
- **Node.js 18 or newer** — https://nodejs.org
- **MongoDB** — pick ONE:
  - **Local:** install MongoDB Community Server and start it (default: `mongodb://127.0.0.1:27017`). MongoDB Compass is a handy viewer.
  - **Cloud (no install):** create a free cluster on MongoDB Atlas, add a database user, allow your IP, and copy the connection string.

## 2. Run it
```bash
npm ci
npm run build

cd server
npm ci
cp .env.example .env      # Windows: copy .env.example .env
# edit .env  → set MONGODB_URI (Atlas) and a long random JWT_SECRET
npm start
```
Open **http://localhost:3000** (the server serves the website too — do not open the HTML files directly or with Live Server, because the pages need the `/api` routes).

First start creates the default admin automatically: `admin@parkease.com` / `Admin@123` (change it in `.env` before the first run).

## React driver and admin screens
After running the project-root build, the React screens are served at the existing **http://localhost:3000/parking.html** (driver) and **http://localhost:3000/admin.html** (admin) URLs. The same app is also available at **http://localhost:3000/react-app/**. The landing page and login page remain at `/` and `/login.html`.

Build the React app from the project root:
```bash
npm ci
npm run build
```
For Vite development with hot reload, run `npm run dev` from the project root and open **http://localhost:5173/react-app/**. The dev server proxies API requests to the Express server on port 3000. The Express dashboard URLs use the production build in `public/react-app/`; rebuild after frontend changes before checking those URLs.

The driver and admin screens include a persisted light/dark theme, live booking expiry countdowns, and toast notifications. QR/counter checkout is **demo-only**: it does not charge or transfer money. Downloaded receipts are PDFs labeled as simulations.

## 3. What is stored in MongoDB (database `parkease`)
| Collection | Contents |
|---|---|
| `users` | name, email (unique), bcrypt password hash, role (`user` / `admin`) |
| `bookings` | level, spot, driver, email, car number, hours, amount, payment demo status, start/end time, status (`active` / `completed` / `released`) |

Bookings are never deleted: when a slot ends they become `completed`, and early checkout makes them `released`. So you keep a full history in the database.

## 4. Rules enforced by the server
- Separate **Admin** and **Driver** accounts. Passwords are hashed (bcrypt); login works only with the exact password. Login returns a signed token (JWT, 12 h) that is checked on every request.
- **Same email can book several cars**, but a **car number** can only have one active booking across all 3 basements (`Car number … already exists`).
- A **spot** can only have one active booking. Two people clicking the same spot at the same moment: exactly one wins (MongoDB unique indexes, tested with 12 simultaneous requests).
- **Vehicle photo (Multer):** booking requires a photo of the vehicle with the car number visible (JPG / PNG / WEBP, max 5 MB). Multer saves it in `server/uploads/` under a random name; the server also checks the file's real contents, not just its name, and deletes the file again if the booking is refused. The photo shows in the booking details (click it to open the full picture) and as a thumbnail in the admin table. Only the owner and admins can view a photo.
- **Price is calculated on the server** from the spot layout, not sent by the browser. Basement 1 has a ₹20/hour level surcharge, Basement 2 ₹10/hour, and Basement 3 no level surcharge. When a basement reaches 65% occupancy, gate-adjacent spots add ₹20/hour. The parking screen shows occupancy, busy status, and current prices.
- **React checkout is simulated only.** It records `demo-paid` for the booking owner and creates a downloadable PDF receipt that says no payment was processed. No payment gateway is connected.
- Other drivers can see that a spot is taken and until when, but not the owner's name / email / car. Drivers cannot release bookings; only an admin can release a spot before its slot expires.
- Slots that have ended free up automatically (checked on every request and every 30 s).
- New admin accounts need `ADMIN_ACCESS_CODE` from `.env`.

## 5. API
| Method | URL | Who | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | anyone | create account |
| POST | `/api/auth/login` | anyone | sign in, returns token |
| GET | `/api/auth/me` | signed in | current user |
| GET | `/api/bookings` | signed in | all active bookings (details hidden unless yours / admin) |
| GET | `/api/bookings/pricing` | signed in | current occupancy and spot prices for each basement |
| POST | `/api/bookings` | signed in | book — multipart form: `level, spotNumber, vehicleNumber, duration, name, vehiclePhoto` (file) |
| POST | `/api/bookings/:id/demo-payment` | booking owner | record a simulated payment method; no real charge |
| GET | `/api/bookings/:id/photo` | owner / admin | the uploaded vehicle photo |
| DELETE | `/api/bookings/:id` | admin | release an active booking |

## 6. Folder structure
```
ParkEase/
├── public/                 → landing/login source and built React output (served by Express)
│   ├── index.html, login.html, parking.html, admin.html
│   ├── react-app/          → generated React production build
│   ├── logo.svg            → ParkEase logo (used on every page + browser tab icon)
│   ├── auth.js             → API client + session
│   ├── login.js, script.js, admin.js
│   ├── *.css, theme.css    → styling & colours
│   └── data/parkingLotSeed.json → spot layout (same for every basement)
└── server/
    ├── server.js           → Express app, starts everything
    ├── config/db.js        → MongoDB connection
    ├── config/spots.js     → loads the spot layout
    ├── config/upload.js    → Multer (photo upload rules)
    ├── uploads/            → saved vehicle photos (not public)
    ├── models/User.js, Booking.js
    ├── middleware/auth.js  → JWT check
    ├── routes/auth.js, bookings.js
    └── .env.example
```

## 7. Before putting it online
- Set a strong `JWT_SECRET`, `ADMIN_ACCESS_CODE` and `DEFAULT_ADMIN_PASSWORD`, and set `NODE_ENV=production`.
- Serve it over HTTPS (host behind Render / Railway / Nginx, etc.).
- Never commit `.env`.
