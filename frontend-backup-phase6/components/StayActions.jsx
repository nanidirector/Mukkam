import { useState } from "react";
import api from "../services/api";

export default function StayActions({
  booking: b,
  today,
  busy,
  run,
  setItems,
}) {

  const [link, setLink] = useState("");

  const [started, setStarted] = useState(
    Boolean(b.payment)
  );

  const [note, setNote] = useState("");

  const receipt = "staytrail:review:" + b.id;

  // Update booking information

  function update(changes) {

    setItems((list) =>
      list.map((item) =>
        item.id === b.id
          ? { ...item, ...changes }
          : item
      )
    );
  }

  // Initiate or verify online payment

  function checkout() {

    if (
      !started &&
      !window.confirm(
        "Start online checkout? You cannot switch to cash afterwards."
      )
    ) {
      return;
    }

    run(async () => {

      setNote("");

      const path = `/bookings/${b.id}`;

      const res = await api.post(
        path + "/checkout",
        {
          method: "online",
        }
      );

      // Payment is still pending

      if (
        res.status === 202 ||
        res.data?.paid === false
      ) {

        const url = new URL(res.data.url);

        const allowedOrigins = [
          "https://rzp.io",
          "https://razorpay.com",
          "https://pages.razorpay.com",
        ];

        if (!allowedOrigins.includes(url.origin)) {

          setLink("");

          return setNote(
            "Unrecognized payment link. Contact the hotel."
          );
        }

        setStarted(true);
        setLink(url.href);

        setNote(
          "Payment pending. Pay once, then return here and check the payment."
        );

        return;
      }

      // Verify using the latest backend record

      setStarted(true);
      setLink("");

      const { data } = await api.get(path);

      const current = data.booking;

      if (
        current?.status !== "completed" ||
        !current.payment?.paidAt
      ) {

        return setNote(
          "Payment is not confirmed. Check again before paying."
        );
      }

      update({
        status: current.status,
        payment: current.payment,
      });

      setNote("Payment verified.");
    });
  }

  // Submit hotel review

  function review(e) {

    e.preventDefault();

    const form = new FormData(e.currentTarget);

    const rating = Number(form.get("rating"));

    const comment = form
      .get("comment")
      .trim();

    if (!comment) {
      return setNote("Please enter your feedback.");
    }

    run(async () => {

      await api.post(
        `/bookings/${b.id}/review`,
        {
          rating,
          comment,
        }
      );

      update({
        reviewed: true,
      });

      try {
        sessionStorage.setItem(
          receipt,
          "submitted"
        );
      } catch {
        // Browser storage may be disabled.
      }

      setNote(
        "Review submitted. Search again to see the updated rating."
      );

    });
  }

  let reviewed = b.review || b.reviewed;

  try {
    reviewed ||= sessionStorage.getItem(receipt);
  } catch {
    // The backend still enforces one review.
  }

  const eligible =
  import.meta.env.VITE_ONLINE_PAYMENTS === "true" &&
  b.status === "confirmed" &&
  b.checkOut <= today &&
  !b.payment?.paidAt &&
  (!b.payment || b.payment.method === "online");
  return (
    <>

      {note && (
        <p role="status">{note}</p>
      )}

      {b.payment?.paidAt && (
        <p>Paid · {b.payment.method}</p>
      )}

      {/* Online payment */}

      {eligible && (
        <>

          {link && (
            <p>
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Razorpay in a new tab
              </a>
            </p>
          )}

          <button
            disabled={busy}
            onClick={checkout}
          >
            {started
              ? "Check payment"
              : "Pay online"}
          </button>

        </>
      )}

      {/* Hotel review */}

      {b.status === "completed" && !reviewed && (

        <details>

          <summary>
            Rate your stay
          </summary>

          <form onSubmit={review}>

            <label>
              Rating

              <select
                name="rating"
                required
                defaultValue=""
              >

                <option value="" disabled>
                  Choose stars
                </option>

                {[5, 4, 3, 2, 1].map((n) => (

                  <option
                    key={n}
                    value={n}
                  >
                    {n} / 5
                  </option>

                ))}

              </select>

            </label>

            <label>
              Comment

              <input
                name="comment"
                required
                maxLength={500}
              />

            </label>

            <button disabled={busy}>
              Submit review
            </button>

          </form>

        </details>

      )}

    </>
  );
}