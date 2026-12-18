import { useEffect, useRef, useState } from "react";

import {
  BedDouble,
  MapPin,
  X
} from "lucide-react";

import api from "../services/api";
import { BookRoom } from "./Bookings";

export default function HotelDetails({
  hotel,
  trip,
  summary,
  close
}) {
  const box = useRef(null);

  const [photo, setPhoto] = useState(0);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!box.current.open) {
      box.current.showModal();
    }

    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      const [info, types, extra] = await Promise.all([
        api.get(hotel.url, { signal }),

        api.get(hotel.url + "/rooms", {
          signal
        }),

        api
          .get(hotel.url + "/extras", {
            signal
          })
          .catch(() => null)
      ]);

      const {
        checkIn,
        checkOut,
        guests,
        roomsBooked
      } = trip;

      const params = {
        checkIn,
        checkOut,
        guests,
        roomsBooked
      };

      const suitable = types.data.rooms.filter(
        (room) => room.maxGuests * roomsBooked >= guests
      );

      const quotes = await Promise.all(
        suitable.map(async (room) => {
          const response = await api.get(
            `/rooms/${room.id}/availability`,
            {
              params,
              signal
            }
          );

          return {
            ...room,
            canBook: response.data.canBook,
            totalAmountPaise:
              response.data.totalAmountPaise
          };
        })
      );

      return {
        info: info.data.hotel || hotel,
        reviews: extra?.data.reviews,
        rooms: quotes.filter((room) => room.canBook)
      };
    }

    load()
      .then((data) => {
        if (!signal.aborted) {
          setResult(data);
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          setResult(false);
        }
      });

    return () => controller.abort();
  }, [hotel, trip, retry]);

  return (
    <dialog
      ref={box}
      className="detail"
      aria-label={hotel.name}
      onClose={(event) => {
        if (event.target === event.currentTarget) {
          close();
        }
      }}
    >
      <button
        className="dismiss"
        aria-label="Close hotel"
        onClick={() => box.current.close()}
      >
        <X />
      </button>

      {hotel.cover && (
        <img
          key={photo}
          className="wide"
          src={hotel.photos[photo] || hotel.cover}
          alt={
            hotel.photos.length
              ? hotel.name
              : "Destination photo of " + hotel.city
          }
        />
      )}

      <div className="inside">
        {hotel.photos.length > 1 && (
          <div className="thumbs">
            {hotel.photos.map((src, index) => (
              <button
                key={src}
                onClick={() => setPhoto(index)}
                aria-pressed={photo === index}
              >
                <img
                  src={src}
                  alt={"Photo " + (index + 1)}
                />
              </button>
            ))}
          </div>
        )}

        {!hotel.photos.length && (
          <small>No property photos uploaded.</small>
        )}

        <h2>{hotel.name}</h2>

        {result === null ? (
          <p role="status">
            Checking rooms…
          </p>
        ) : !result ? (
          <button
            onClick={() => {
              setResult(null);
              setRetry(retry + 1);
            }}
          >
            Unable to check rooms. Retry
          </button>
        ) : (
          <>
            <p>
              <MapPin size={16} />
              {" "}

              {[
                result.info.address,
                hotel.city,
                hotel.state
              ]
                .filter(Boolean)
                .join(", ")}
            </p>

            <p>{result.info.description}</p>

            <div className="perks">
              {hotel.amenities.map((amenity) => (
                <span key={amenity}>
                  {amenity}
                </span>
              ))}
            </div>

            <h3>Choose your room</h3>

            <p>{summary}</p>

            {!result.rooms.length && (
              <p>
                No available rooms for this stay.
                Try other dates or more rooms.
              </p>
            )}

            {result.rooms.map((room) => (
              <div className="rate" key={room.id}>
                <div>
                  <b>
                    <BedDouble size={19} />
                    {" "}
                    {room.name}
                  </b>

                  <p>
                    {room.bedType} bed · Up to{" "}
                    {room.maxGuests} guests per room
                  </p>
                </div>

                <div>
                  <strong>
                    ₹
                    {(
                      Number(room.totalAmountPaise) / 100
                    ).toLocaleString("en-IN")}
                  </strong>

                  {" "}total

                  <small>Pay at hotel</small>
                </div>

                <BookRoom
                  hotel={hotel}
                  room={room}
                  search={trip}
                  onDone={close}
                />
              </div>
            ))}

            <h3>Guest reviews</h3>

            {!result.reviews?.length && (
              <p>
                {result.reviews
                  ? "Be the first to review this stay."
                  : "Reviews are temporarily unavailable."}
              </p>
            )}

            {result.reviews?.map((review, index) => (
              <p key={review.id ?? index}>
                <b>★ {review.rating}/5</b>
                {" · "}
                {review.comment}
              </p>
            ))}
          </>
        )}
      </div>
    </dialog>
  );
}