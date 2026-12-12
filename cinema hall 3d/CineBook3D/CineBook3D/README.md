# CineBook 3D

A working starter project for a single-auditorium cinema booking website. It includes a real-time 3D seat map, showtime selection, seat availability, persistent SQLite bookings and a demo confirmation ticket.

## Requirements

- Node.js 20 LTS or newer
- VS Code
- Internet connection for the Three.js and Google Fonts CDN

## Run in VS Code

1. Extract the `CineBook3D.zip` folder.
2. Open the extracted `CineBook3D` folder in VS Code.
3. Open **Terminal → New Terminal**.
4. Check Node and npm:

   ```bash
   node -v
   npm -v
   ```

5. Install packages:

   ```bash
   npm install
   ```

6. Start the website:

   ```bash
   npm start
   ```

7. Open this address in your browser:

   `http://localhost:3000`

Keep the terminal running while you use the website. Stop the server with `Ctrl + C`.

For automatic restart while editing, use `npm run dev`.

## What works

- 3D auditorium built with Three.js.
- Drag to rotate, scroll to zoom, top view and reset view.
- 80 individually clickable seats (rows A–H, seats 1–10).
- Rows A and B are VIP (Rs. 500); rows C–H are standard (Rs. 350).
- Four demo showtimes, each with its own seat availability.
- Booked seats are disabled and refresh every 15 seconds.
- Booking validation and atomic seat booking in SQLite.
- Booking data persists in `data/cinebook.sqlite`.
- Demo confirmation ticket and booking reference.
- Admin demo endpoint: `http://localhost:3000/api/admin/bookings`

## Important demo limitations

- The movie title, poster artwork and showtimes are sample content.
- The checkout is a demo. It does not collect money or connect to eSewa, Khalti, cards or any payment gateway.
- The QR-like booking reference is text only, not a scannable admission QR.
- The admin endpoint is intentionally unprotected for local development. Add authentication and authorization before exposing it.
- This starter does not yet include customer accounts, cancellation/refunds, email/SMS delivery, seat-hold expiry or production deployment hardening.
- Three.js and OrbitControls are loaded from jsDelivr, so the 3D view needs internet access.

## Project structure

```text
CineBook3D/
├── public/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── src/
│   └── database.js
├── data/                 # created automatically on first run
├── package.json
├── server.js
└── README.md
```

## Useful API routes

- `GET /api/config` — hall and showtime configuration.
- `GET /api/seats?showtime=5:00%20PM` — seat availability.
- `POST /api/bookings` — create a booking.
- `GET /api/admin/bookings` — view recent bookings (local demo only).

Example booking request:

```json
{
  "customerName": "A Customer",
  "email": "customer@example.com",
  "showtime": "5:00 PM",
  "seats": ["C4", "C5"]
}
```

## Reset all demo bookings

1. Stop the server with `Ctrl + C`.
2. Delete `data/cinebook.sqlite` (and its `-shm` / `-wal` files if present).
3. Start the server again with `npm start`.

The database will be recreated with all seats available.
