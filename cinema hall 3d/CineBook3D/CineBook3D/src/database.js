const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const dataDir = path.join(__dirname, "..", "data");
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "cinebook.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS seats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    showtime TEXT NOT NULL,
    seat_code TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'booked')),
    UNIQUE(showtime, seat_code)
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_ref TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    email TEXT NOT NULL,
    showtime TEXT NOT NULL,
    seat_codes TEXT NOT NULL,
    total_amount INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const showtimes = ["10:30 AM", "1:45 PM", "5:00 PM", "8:15 PM"];
const insertSeat = db.prepare("INSERT OR IGNORE INTO seats (showtime, seat_code) VALUES (?, ?)");
const seed = db.transaction(() => {
  for (const showtime of showtimes) {
    for (let row = 0; row < 8; row++) {
      const rowLetter = String.fromCharCode(65 + row);
      for (let number = 1; number <= 10; number++) {
        insertSeat.run(showtime, `${rowLetter}${number}`);
      }
    }
  }
});
seed();

function bookSeats({ customerName, email, showtime, seats }) {
  const allowedShowtimes = new Set(showtimes);
  if (!allowedShowtimes.has(showtime)) {
    throw new Error("Invalid showtime.");
  }

  const transaction = db.transaction(() => {
    const placeholders = seats.map(() => "?").join(",");
    const rows = db.prepare(`
      SELECT seat_code, status FROM seats
      WHERE showtime = ? AND seat_code IN (${placeholders})
    `).all(showtime, ...seats);

    const found = new Set(rows.map(row => row.seat_code));
    const invalid = seats.filter(seat => !/^[A-H](10|[1-9])$/.test(seat) || !found.has(seat));
    if (invalid.length) throw new Error(`Invalid seat selection: ${invalid.join(", ")}`);

    const unavailable = rows.filter(row => row.status !== "available").map(row => row.seat_code);
    if (unavailable.length) {
      const error = new Error("One or more seats are already booked.");
      error.code = "SEAT_TAKEN";
      error.seats = unavailable;
      throw error;
    }

    const updateSeat = db.prepare(`
      UPDATE seats SET status = 'booked'
      WHERE showtime = ? AND seat_code = ? AND status = 'available'
    `);
    for (const seat of seats) {
      const result = updateSeat.run(showtime, seat);
      if (result.changes !== 1) {
        const error = new Error("Seat was just booked by another customer.");
        error.code = "SEAT_TAKEN";
        error.seats = [seat];
        throw error;
      }
    }

    const bookingRef = `CB${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
    const totalAmount = seats.length * 350;
    db.prepare(`
      INSERT INTO bookings (booking_ref, customer_name, email, showtime, seat_codes, total_amount)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(bookingRef, customerName, email, showtime, seats.join(", "), totalAmount);

    return { bookingRef, customerName, email, showtime, seats, totalAmount };
  });

  return transaction.immediate();
}

module.exports = { prepare: db.prepare.bind(db), bookSeats };
