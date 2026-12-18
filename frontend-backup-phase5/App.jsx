import { useEffect, useState } from "react";
import api from "./services/api";
import Navbar from "./components/Navbar";
import { BookRoom } from "./components/Bookings";

function tomorrow(day) {
  if (!day) return "";

  const date = new Date(day + "T00:00:00Z");

  date.setUTCDate(date.getUTCDate() + 1);

  return date.toISOString().slice(0, 10);
}

function shortDate(day) {
  return new Date(day + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Hotel Card Component

function HotelCard({ hotel, search }) {
  const [extra, setExtra] = useState(null);
  const [rooms, setRooms] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const photo = extra?.photos?.[0];

  // Fetch hotel photos, amenities and reviews

  useEffect(() => {
    const controller = new AbortController();

    api
      .get(`/hotels/${hotel.id}/extras`, {
        signal: controller.signal,
      })
      .then((res) => setExtra(res.data))
      .catch(() => {
        // Hotel information can still display without photos.
      });

    return () => controller.abort();
  }, [hotel.id]);

  // Check available rooms

  async function checkRooms() {
    if (rooms) {
      return setRooms(null);
    }

    setBusy(true);
    setError("");

    try {
      const { checkIn, checkOut, guests, roomsBooked } = search;

      const params = {
        checkIn,
        checkOut,
        guests,
        roomsBooked,
      };

      const { data } = await api.get(
        `/hotels/${hotel.id}/rooms`
      );

      const options = data.rooms.filter(
        (room) => room.maxGuests * roomsBooked >= guests
      );

      const prices = await Promise.all(
        options.map(async (room) => {
          const res = await api.get(
            `/rooms/${room.id}/availability`,
            { params }
          );

          return {
            ...room,
            ...res.data,
          };
        })
      );

      setRooms(prices.filter((room) => room.canBook));
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not check rooms. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article>
      <div className="hotel">

        <div className="cover landscape">
          {photo && (
            <img
              src={api.getUri({
                url: `/photos/${photo.id}`,
              })}
              alt={hotel.name}
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          )}
        </div>

        <div>
          <small>
            {hotel.city}, {hotel.state}
          </small>

          <h3>{hotel.name}</h3>

          {extra?.rating != null && (
            <strong>
              ★ {Number(extra.rating).toFixed(1)} / 5
            </strong>
          )}

          <p>
            {extra?.amenities?.slice(0, 4).join(" · ")}
          </p>
          {extra?.reviews?.length > 0 && (

  <details>

    <summary>
      Guest reviews
    </summary>

    {extra.reviews.map((review, index) => (

      <p key={review.id ?? index}>

        <b>
          ★ {review.rating}/5
        </b>

        {" "}· {review.comment}

      </p>

    ))}

  </details>

)}
        </div>

        <button
          onClick={checkRooms}
          disabled={busy}
          aria-expanded={!!rooms}
        >
          {busy
            ? "Checking…"
            : rooms
            ? "Hide rooms"
            : "Check rooms →"}
        </button>

      </div>

      {error && <p role="alert">{error}</p>}

      {rooms?.length === 0 && (
        <p>No rooms match these dates and guest count.</p>
      )}

      {rooms?.map((room) => (

  <div className="price" key={room.id}>

    <span>
      {room.name} · Up to {room.maxGuests} guests per room
    </span>

    <b>
      ₹
      {(Number(room.totalAmountPaise) / 100)
        .toLocaleString("en-IN")}{" "}
      total
    </b>

    <BookRoom
      hotel={hotel}
      room={room}
      search={search}
      onDone={() => setRooms(null)}
    />

  </div>

))}
    

    </article>
  );
}

// Main Application

export default function App() {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });

  const [form, setForm] = useState({
    city: "",
    checkIn: tomorrow(today),
    checkOut: tomorrow(tomorrow(today)),
    guests: 2,
    roomsBooked: 1,
  });

  const [search, setSearch] = useState({
    ...form,
    page: 1,
  });

  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  // Fetch hotels from backend

  useEffect(() => {
    const controller = new AbortController();

    const { city, page } = search;

    api
      .get("/hotels", {
        params: {
          city: city || undefined,
          page,
        },
        signal: controller.signal,
      })
      .then((res) => {
        if (!Array.isArray(res.data.hotels)) {
          throw new Error();
        }

        setResults(res.data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.message ||
              "Could not load hotels. Check your API connection."
          );
        }
      });

    return () => controller.abort();
  }, [search]);

  // Handle input changes

  function update(e) {
    const { name, value, type } = e.target;

    const next = {
      ...form,
      [name]: type === "number" && value
        ? Number(value)
        : value,
    };

    if (name === "checkIn" && value >= form.checkOut) {
      next.checkOut = tomorrow(value);
    }

    setForm(next);
  }

  // Search hotels and handle pagination

  function load(values, page = 1) {
    setResults(null);
    setError("");

    setSearch({
      ...values,
      city: values.city.trim(),
      page,
    });
  }

  return (
    <main>

      {/* Navigation */}
<Navbar />

      {/* Hero Section */}

      <header className="landscape">
        <small>EXPLORE INDIA</small>
        <h1>Where to next?</h1>
      </header>

      {/* Search Form */}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          load(form);
        }}
      >

        <label>
          Destination

          <input
            name="city"
            value={form.city}
            placeholder="Any city"
            onChange={update}
          />
        </label>

        <label>
          Check-in

          <input
            name="checkIn"
            type="date"
            min={today}
            value={form.checkIn}
            onChange={update}
            required
          />
        </label>

        <label>
          Check-out

          <input
            name="checkOut"
            type="date"
            min={tomorrow(form.checkIn)}
            value={form.checkOut}
            onChange={update}
            required
          />
        </label>

        <label>
          Guests

          <input
            name="guests"
            type="number"
            min="1"
            value={form.guests}
            onChange={update}
            required
          />
        </label>

        <label>
          Rooms

          <input
            name="roomsBooked"
            type="number"
            min="1"
            max={form.guests}
            value={form.roomsBooked}
            onChange={update}
            required
          />
        </label>

        <button type="submit">
          Search hotels
        </button>

      </form>

      {/* Hotel Listings */}

      <section id="hotels" aria-live="polite">

        <h2>
          {search.city
            ? `Hotels in ${search.city}`
            : "Explore hotels"}
        </h2>

        <p>
          {shortDate(search.checkIn)} →{" "}
          {shortDate(search.checkOut)} · Guests: {search.guests}
          {" "}· Rooms: {search.roomsBooked}
        </p>

        {error && <p role="alert">{error}</p>}

        {!results && !error && (
          <p>Finding hotels…</p>
        )}

        {results?.hotels.length === 0 && (
          <p>No hotels found. Try another city.</p>
        )}

        {results?.hotels.map((hotel) => (
          <HotelCard
            key={hotel.id}
            hotel={hotel}
            search={search}
          />
        ))}

        {/* Pagination */}

        {results?.pages > 1 && (
          <footer>

            <button
              disabled={search.page === 1}
              onClick={() => load(search, search.page - 1)}
            >
              Previous
            </button>

            {search.page} / {results.pages}

            <button
              disabled={search.page >= results.pages}
              onClick={() => load(search, search.page + 1)}
            >
              Next
            </button>

          </footer>
        )}

      </section>

    </main>
  );
}