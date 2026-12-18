import { useRef, useState } from "react";

import api from "../services/api";

import StayActions from "./StayActions";

// ========================================
// UTILITY FUNCTIONS
// ========================================

function money(paise) {
  return (
    "₹" +
    (Number(paise) / 100).toLocaleString("en-IN")
  );
}

function date(day) {
  return new Date(
    day + "T12:00:00Z"
  ).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata"
  });
}

// ========================================
// BOOK ROOM COMPONENT
// ========================================

export function BookRoom({
  hotel,
  room,
  search,
  onDone
}) {
  const dialog = useRef(null);

  const [customer, setCustomer] = useState(null);

  const [booking, setBooking] = useState(null);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const {
    checkIn,
    checkOut,
    roomsBooked,
    guests
  } = search;

  const stay = {
    roomId: room.id,
    checkIn,
    checkOut,
    roomsBooked,
    guests
  };

  // Open booking confirmation dialog

  async function open() {
    if (busy || dialog.current.open) {
      return;
    }

    setCustomer(null);

    setBooking(null);

    setError("");

    setBusy(true);

    dialog.current.showModal();

    try {
      const { data } = await api.get("/auth/me");

      if (data.user?.role === "customer") {
        setCustomer(data.user);
      } else {
        setError(
          "Sign in with a customer account to book."
        );
      }
    } catch (err) {
      setError(
        err.response?.status === 401
          ? "Close the hotel details and sign in to book."
          : "Could not verify your account. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  // Confirm reservation

  async function confirmBooking() {
    if (busy || !customer || booking) {
      return;
    }

    setBusy(true);

    setError("");

    try {
      // Reuse the same key if a request is retried.

      const slot =
        "staytrail:" +
        customer.id +
        ":" +
        JSON.stringify(stay);

      const key =
        sessionStorage.getItem(slot) ||
        crypto.randomUUID();

      sessionStorage.setItem(slot, key);

      const { data } = await api.post(
        "/bookings",
        {
          ...stay,
          idempotencyKey: key
        }
      );

      if (!data.booking?.id) {
        throw new Error("Missing booking ID");
      }

      setBooking(data.booking);

      sessionStorage.removeItem(slot);
    } catch (err) {
      if (err.response?.status === 401) {
        setCustomer(null);
      }

      setError(
        err.response?.data?.message ||
          "Could not confirm the booking. Check My bookings before retrying."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={open}
      >
        Book now
      </button>

      <dialog
        ref={dialog}
        className="account"
        aria-label="Room booking"
        onCancel={(e) => {
          if (busy) {
            e.preventDefault();
          }
        }}
        onClose={() => {
          if (booking) {
            onDone?.();
          }
        }}
      >
        <h2>
          {booking
            ? "Booking #" + booking.id
            : "Review your stay"}
        </h2>

        <div className="account-row">
          <b>
            {hotel.name} · {room.name}
          </b>

          <p>
            {date(checkIn)}
            {" – "}
            {date(checkOut)}
          </p>

          <p>
            Guests: {guests} · Rooms: {roomsBooked}
          </p>

          <b>
            {booking
              ? "Total"
              : "Estimated total"}
            :{" "}
            {money(
              booking?.totalAmountPaise ??
                room.totalAmountPaise
            )}
          </b>
        </div>

        {busy && (
          <p role="status">
            One moment…
          </p>
        )}

        {error && (
          <p role="alert">{error}</p>
        )}

        {booking && (
          <p role="status">
            Booking status · {booking.status}
          </p>
        )}

        {customer && !booking && (
          <>
            <p>
              Booking for{" "}
              <b>{customer.name}</b>.
              Pay at the hotel.
              Cancellation closes at midnight
              IST on the check-in date.
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={confirmBooking}
            >
              Confirm booking
            </button>
          </>
        )}

        <button
          type="button"
          className="switch"
          disabled={busy}
          onClick={() =>
            dialog.current.close()
          }
        >
          {booking ? "Done" : "Close"}
        </button>
      </dialog>
    </>
  );
}

// ========================================
// CUSTOMER BOOKING HISTORY COMPONENT
// ========================================

export function BookingHistory({
  user,
  items = [],
  setItems,
  busy,
  setBusy,
  onExpired,
  onApply,
  onExplore
}) {
  const [filter, setFilter] = useState("All");

  const [search, setSearch] = useState("");

  const [shown, setShown] = useState(4);

  const [next, setNext] = useState(2);

  const [more, setMore] = useState(
    items.length >= 20
  );

  const [message, setMessage] = useState("");

  const [error, setError] = useState("");

  // Current Indian date

  const today = new Date().toLocaleDateString(
    "sv-SE",
    {
      timeZone: "Asia/Kolkata"
    }
  );

  // Customer profile information

  const name =
    user?.name?.trim() || "Guest";

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  const hotel = (booking) =>
    booking.room?.hotel?.name ||
    "Hotel stay";

  // Search and filter bookings

  const query = search.trim().toLowerCase();

  const visible = items.filter((booking) => {
    const text = [
      hotel(booking),
      booking.room?.name,
      "#" + booking.id,
      booking.checkIn,
      booking.checkOut
    ].join(" ");

    const matchesFilter =
      filter === "All" ||
      booking.status === filter.toLowerCase();

    const matchesSearch = text
      .toLowerCase()
      .includes(query);

    return matchesFilter && matchesSearch;
  });

  // ========================================
  // CENTRALIZED REQUEST HANDLING
  // ========================================

  async function run(action) {
    if (busy) return;

    setBusy(true);

    setMessage("");

    setError("");

    try {
      await action();
    } catch (err) {
      if (err.response?.status === 401) {
        onExpired?.();

        return;
      }

      setError(
        err.response?.data?.message ||
          "Couldn't complete the request. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  // ========================================
  // LOAD OLDER BOOKINGS
  // ========================================

  function loadMore() {
    run(async () => {
      const { data } = await api.get(
        "/bookings",
        {
          params: {
            page: next
          }
        }
      );

      const ids = new Set(
        items.map((booking) => booking.id)
      );

      const fresh = data.bookings.filter(
        (booking) => !ids.has(booking.id)
      );

      setItems((old) => [
        ...old,
        ...fresh
      ]);

      setNext(next + 1);

      setShown((number) => number + 4);

      setMore(
        fresh.length > 0 &&
          (data.pages != null
            ? next < data.pages
            : data.bookings.length === 20)
      );
    });
  }

  // ========================================
  // CANCEL BOOKING
  // ========================================

  function cancel(booking) {
    const confirmed = window.confirm(
      `Cancel booking #${booking.id} at ${hotel(
        booking
      )} for ${date(booking.checkIn)}?`
    );

    if (!confirmed) return;

    run(async () => {
      const { data } = await api.patch(
        `/bookings/${booking.id}/cancel`
      );

      if (
        data.booking?.status !== "cancelled"
      ) {
        throw new Error(
          "Cancellation was not confirmed"
        );
      }

      setItems((old) =>
        old.map((item) =>
          item.id === booking.id
            ? {
                ...item,
                status: "cancelled"
              }
            : item
        )
      );

      setMessage(
        `Booking #${booking.id} cancelled.`
      );
    });
  }

  // ========================================
  // PRINT BOOKING CONFIRMATION
  // ========================================

  function printStay(event) {
    const ticket =
      event.currentTarget.closest("article");

    ticket.classList.add("print-stay");

    try {
      window.print();
    } finally {
      ticket.classList.remove("print-stay");
    }
  }

  // ========================================
  // CUSTOMER INTERFACE
  // ========================================

  return (
    <section className="trips">
      {/* Customer profile banner */}

      <div className="traveller">
        <span aria-hidden="true">
          {initials}
        </span>

        <div>
          <small>
            STAYTRAIL · TRAVELLER
          </small>

          <h3>{name}</h3>

          <div>{user?.email}</div>
        </div>

        {onExplore && (
          <button
            disabled={busy}
            onClick={onExplore}
          >
            Find a stay ↗
          </button>
        )}
      </div>

      {/* Empty booking history */}

      {!items.length ? (
        <div className="no-trips">
          <h3>
            Your first trip starts here
          </h3>

          <p>
            After you book a room, you can
            manage your stay here.
          </p>

          {onApply && (
            <button
              className="switch"
              disabled={busy}
              onClick={onApply}
            >
              Apply to list a hotel
            </button>
          )}
        </div>
      ) : (
        <div className="trip-tools">
          {[
            "All",
            "Confirmed",
            "Completed",
            "Cancelled"
          ].map((label) => (
            <button
              key={label}
              aria-pressed={filter === label}
              onClick={() => {
                setFilter(label);

                setShown(4);
              }}
            >
              {label}
            </button>
          ))}

          <input
            type="search"
            placeholder="Hotel, room or booking ID"
            aria-label="Search loaded bookings"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);

              setShown(4);
            }}
          />
        </div>
      )}

      {/* Loading and error messages */}

      {busy && (
        <p role="status">
          Updating your bookings…
        </p>
      )}

      {message && (
        <p role="status">{message}</p>
      )}

      {error && (
        <p role="alert">{error}</p>
      )}

      {items.length > 0 &&
        !visible.length && (
          <p>
            No matches in the bookings
            loaded so far.
          </p>
        )}

      {/* Booking cards */}

      {visible
        .slice(0, shown)
        .map((booking) => {
          const nights =
            (Date.parse(booking.checkOut) -
              Date.parse(booking.checkIn)) /
            86400000;

          const cancellable =
            booking.status === "confirmed" &&
            booking.checkIn > today;

          const payment =
            booking.payment?.paidAt
              ? "Paid"
              : booking.status === "cancelled"
                ? "Cancelled"
                : booking.payment
                  ? "Payment pending"
                  : "Pay at hotel";

          return (
            <article
              key={booking.id}
              className="ticket"
            >
              {/* Hotel information */}

              <div className="ticket-head">
                <div>
                  <small>
                    STAYTRAIL · BOOKING #
                    {booking.id}
                  </small>

                  <h3>
                    {hotel(booking)}
                  </h3>

                  <p>
                    {booking.room?.name ||
                      "Room"}

                    {" · "}

                    {nights} night
                    {nights !== 1 && "s"}
                  </p>
                </div>

                <span
                  className={booking.status}
                >
                  {booking.status}
                </span>
              </div>

              {/* Booking information */}

              <div className="ticket-info">
                <div>
                  <small>Check-in</small>

                  {date(booking.checkIn)}
                </div>

                <div>
                  <small>Check-out</small>

                  {date(booking.checkOut)}
                </div>

                <div>
                  <small>Reservation</small>

                  {booking.guests} guest
                  {booking.guests !== 1 &&
                    "s"}

                  {" · "}

                  {booking.roomsBooked} room
                  {booking.roomsBooked !==
                    1 && "s"}
                </div>

                <div>
                  <small>
                    Total · {payment}
                  </small>

                  {money(
                    booking.totalAmountPaise
                  )}
                </div>
              </div>

              {/* Booking actions */}

              <div className="ticket-actions">
                <button
                  disabled={busy}
                  onClick={printStay}
                >
                  Print / Save PDF
                </button>

                {cancellable && (
                  <button
                    className="cancel-stay"
                    disabled={busy}
                    onClick={() =>
                      cancel(booking)
                    }
                  >
                    Cancel booking
                  </button>
                )}
              </div>

              {/* Reviews and payment actions */}

              <div className="ticket-review">
                <StayActions
                  booking={booking}
                  today={today}
                  busy={busy}
                  run={run}
                  setItems={setItems}
                />
              </div>
            </article>
          );
        })}

      {/* Pagination */}

      {visible.length > shown ? (
        <button
          className="older"
          onClick={() =>
            setShown(shown + 4)
          }
        >
          Show more stays
        </button>
      ) : (
        more && (
          <button
            className="older"
            disabled={busy}
            onClick={loadMore}
          >
            Load older bookings
          </button>
        )
      )}
    </section>
  );
}