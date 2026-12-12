const express = require("express");
const path = require("path");
const db = require("./src/database");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/config", (req, res) => {
  res.json({
    cinemaName: "CineBook Grand",
    hallName: "Auditorium 1",
    rows: 8,
    seatsPerRow: 10,
    screenName: "CINEBOOK SCREEN",
    showtimes: ["10:30 AM", "1:45 PM", "5:00 PM", "8:15 PM"]
  });
});

app.get("/api/seats", (req, res) => {
  const showtime = String(req.query.showtime || "5:00 PM");
  const seats = db.prepare(`
    SELECT seat_code AS seatCode, status
    FROM seats
    WHERE showtime = ?
    ORDER BY seat_code
  `).all(showtime);
  res.json({ showtime, seats });
});

app.post("/api/bookings", (req, res) => {
  const { customerName, email, showtime, seats } = req.body || {};
  if (!customerName || !email || !showtime || !Array.isArray(seats) || seats.length < 1) {
    return res.status(400).json({ error: "Enter your name, email, showtime and at least one seat." });
  }
  if (customerName.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Please enter a valid name and email address." });
  }
  if (seats.length > 8 || new Set(seats).size !== seats.length) {
    return res.status(400).json({ error: "Choose between 1 and 8 different seats." });
  }

  try {
    const result = db.bookSeats({
      customerName: customerName.trim(),
      email: email.trim(),
      showtime,
      seats
    });
    res.status(201).json(result);
  } catch (error) {
    if (error.code === "SEAT_TAKEN") {
      return res.status(409).json({ error: `These seats are no longer available: ${error.seats.join(", ")}` });
    }
    console.error(error);
    res.status(500).json({ error: "Booking could not be completed. Please try again." });
  }
});

// Demo admin endpoint: list recent bookings. Protect this before deploying publicly.
app.get("/api/admin/bookings", (req, res) => {
  const bookings = db.prepare(`
    SELECT id, booking_ref AS bookingRef, customer_name AS customerName,
           email, showtime, seat_codes AS seatCodes, total_amount AS totalAmount,
           created_at AS createdAt
    FROM bookings ORDER BY id DESC LIMIT 100
  `).all();
  res.json(bookings);
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`CineBook 3D is running at http://localhost:${PORT}`);
});
