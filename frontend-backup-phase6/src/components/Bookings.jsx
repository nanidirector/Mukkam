import { useRef, useState } from "react";
import api from "../services/api";

import StayActions from "./StayActions";
// Convert paise into Indian rupees

function price(paise) {
  return "₹" + (Number(paise) / 100).toLocaleString("en-IN");
}

// Room Booking Component

export function BookRoom({
  hotel,
  room,
  search,
  onDone,
}) {

  const dialog = useRef(null);

  const [customer, setCustomer] = useState(null);
  const [booking, setBooking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const {
    checkIn,
    checkOut,
    roomsBooked,
    guests,
  } = search;

  const stay = {
    roomId: room.id,
    checkIn,
    checkOut,
    roomsBooked,
    guests,
  };

  // Verify customer before booking

  async function open() {
    setCustomer(null);
    setMessage("");
    setBusy(true);

    dialog.current.showModal();

    try {
      const { data } = await api.get("/auth/me");

      if (data.user?.role === "customer") {
        setCustomer(data.user);
      } else {
        setMessage(
          "Sign in with a customer account to book."
        );
      }
    } catch (err) {
      setMessage(
        err.response?.status === 401
          ? "Close this window and sign in from the top menu."
          : "Could not verify your account. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  // Confirm booking

  async function confirmBooking() {
    if (busy || !customer || booking) return;

    setBusy(true);
    setMessage("");

    try {
      // Reuse the same key when retrying a booking

      const slot =
        "staytrail:" +
        customer.id +
        ":" +
        JSON.stringify(stay);

      const key =
        sessionStorage.getItem(slot) ||
        crypto.randomUUID();

      sessionStorage.setItem(slot, key);

      const { data } = await api.post("/bookings", {
        ...stay,
        idempotencyKey: key,
      });

      if (!data.booking?.id) {
        throw new Error();
      }

      setBooking(data.booking);

      sessionStorage.removeItem(slot);

    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          "Could not verify the result. Check My bookings or retry this same stay."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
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
          if (busy) e.preventDefault();
        }}

        onClose={() => {
          if (booking) onDone();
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
            {checkIn} → {checkOut}
          </p>

          <p>
            Guests: {guests} · Rooms: {roomsBooked}
          </p>

          <b>
            {booking ? "Total" : "Estimated total"}:{" "}
            {price(
              booking?.totalAmountPaise ??
              room.totalAmountPaise
            )}
          </b>

        </div>

        {message && (
          <p role="alert">{message}</p>
        )}

        {booking && (
          <p role="status">
            Booking status · {booking.status}
          </p>
        )}

        {busy && (
          <p>One moment…</p>
        )}

        {customer && !booking && (
          <>
            <p>
  Booking for <b>{customer.name}</b>.
  Payment will be collected at the hotel.
  Cancellation closes at midnight IST on
  your check-in day.
</p>

            <button
              disabled={busy}
              onClick={confirmBooking}
            >
              Confirm booking
            </button>
          </>
        )}

        <button
          className="switch"
          disabled={busy}
          onClick={() => dialog.current.close()}
        >
          {booking ? "Done" : "Close"}
        </button>

      </dialog>
    </>
  );
}

// Customer Booking History Component

export function BookingHistory({
  items,
  setItems,
  busy,
  setBusy,
  onExpired,
}) {

  const [page, setPage] = useState(1);
  const [end, setEnd] = useState(false);
  const [message, setMessage] = useState("");

  const today = new Date().toLocaleDateString(
    "sv-SE",
    {
      timeZone: "Asia/Kolkata",
    }
  );

  // Common error handling

  async function run(action) {
    if (busy) return;

    setBusy(true);
    setMessage("");

    try {
      await action();

    } catch (err) {
      if (err.response?.status === 401) {
        return onExpired();
      }

      setMessage(
        err.response?.data?.message ||
          "Could not verify the result. Reopen My bookings to refresh."
      );

    } finally {
      setBusy(false);
    }
  }

  // Cancel booking

  function cancel(item) {

    const confirmed = window.confirm(
      `Cancel booking #${item.id} for ${item.checkIn}?`
    );

    if (!confirmed) return;

    run(async () => {

      const { data } = await api.patch(
        `/bookings/${item.id}/cancel`,
        {}
      );

      if (data.booking?.status !== "cancelled") {
        throw new Error();
      }

      setItems((list) =>
        list.map((booking) =>
          booking.id === item.id
            ? {
                ...booking,
                status: "cancelled",
              }
            : booking
        )
      );

    });
  }

  // Load additional bookings

  function more() {

    run(async () => {

      const { data } = await api.get("/bookings", {
        params: {
          page: page + 1,
        },
      });

      const next = data.bookings.filter(
        (booking) =>
          !items.some((old) => old.id === booking.id)
      );

      if (!next.length) {
        return setEnd(true);
      }

      setItems((list) => [
        ...list,
        ...next,
      ]);

      setPage(page + 1);

    });
  }

  return (
    <>

      {message && (
        <p role="alert">{message}</p>
      )}

      {items.map((booking) => (

        <div
          className="account-row"
          key={booking.id}
        >

          <b>
            #{booking.id} ·{" "}
            {booking.room?.hotel?.name || "Hotel"}
          </b>

          <p>
            {booking.room?.name} · {booking.status}
          </p>

          <p>
            {booking.checkIn} → {booking.checkOut}
          </p>

          <p>
            Rooms: {booking.roomsBooked} ·
            Guests: {booking.guests}
          </p>

          <b>
            {price(booking.totalAmountPaise)} total
          </b>
          <StayActions
  booking={booking}
  today={today}
  busy={busy}
  run={run}
  setItems={setItems}
/>

          {booking.status === "confirmed" &&
            booking.checkIn > today && (

              <button
                className="switch"
                disabled={busy}
                onClick={() => cancel(booking)}
              >
                Cancel booking
              </button>

            )}

        </div>
      ))}

      {end ? (
        <p>End of booking history.</p>
      ) : (
        <button
          disabled={busy}
          className="switch"
          onClick={more}
        >
          Load more
        </button>
      )}

    </>
  );
}