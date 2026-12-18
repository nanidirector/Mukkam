import api from "../services/api";

// Convert HTML form data into a JavaScript object

function fields(e) {
  e.preventDefault();

  return Object.fromEntries(
    new FormData(e.currentTarget)
  );
}

// Create and update hotels

export function HotelForm({ hotel = {}, save }) {

  function submit(e) {
    const body = fields(e);

    if (
      hotel.id &&
      !window.confirm(
        "Submit these changes for another admin review?"
      )
    ) {
      return;
    }

    save(
      () =>
        hotel.id
          ? api.patch(`/hotels/${hotel.id}`, body)
          : api.post("/hotels", body),
      "Hotels"
    );
  }

  return (
    <form onSubmit={submit}>

      {[
        "name",
        "address",
        "city",
        "state",
        "postalCode",
        "description",
      ].map((key) => (

        <label key={key}>

          {key === "postalCode" ? "PIN code" : key}

          <input
            name={key}
            defaultValue={hotel[key] ?? ""}
            required
            pattern={
              key === "postalCode"
                ? "[1-9][0-9]{5}"
                : undefined
            }
          />

        </label>

      ))}

      <button>
        Submit for approval
      </button>

    </form>
  );
}

// Create and update rooms

function RoomForm({ room = {}, url, save }) {

  function submit(e) {

    const body = fields(e);

    // Convert rupees into paise

    body.pricePerNightPaise = Math.round(
      Number(body.price) * 100
    );

    delete body.price;

    body.maxGuests = Number(body.maxGuests);

    if (body.totalRooms) {
      body.totalRooms = Number(body.totalRooms);
    } else {
      delete body.totalRooms;
    }

    save(() =>
      room.id
        ? api.patch(`/rooms/${room.id}`, body)
        : api.post(url + "/rooms", body)
    );
  }

  return (
    <form onSubmit={submit}>

      <label>
        Room type

        <input
          name="name"
          defaultValue={room.name}
          required
        />
      </label>

      <label>
        Nightly rate (₹)

        <input
          name="price"
          type="number"
          min="1"
          step="0.01"
          required
          defaultValue={
            room.id
              ? room.pricePerNightPaise / 100
              : ""
          }
        />
      </label>

      <label>
        Guests per room

        <input
          name="maxGuests"
          type="number"
          min="1"
          defaultValue={room.maxGuests}
          required
        />
      </label>

      <label>
        Inventory

        <input
          name="totalRooms"
          type="number"
          min="1"
          required={!room.id}
          placeholder={
            room.id
              ? "Leave blank to keep"
              : "Number of rooms"
          }
        />
      </label>

      <label>
        Bed type

        <select
          name="bedType"
          defaultValue={room.bedType || "double"}
        >

          {[
            "single",
            "double",
            "queen",
            "king",
            "twin",
          ].map((bed) => (

            <option key={bed}>
              {bed}
            </option>

          ))}

        </select>
      </label>

      <button>
        {room.id ? "Save room" : "Add room"}
      </button>

    </form>
  );
}

// Main property management component

export default function Property({
  hotel,
  rooms,
  extras,
  save,
}) {

  const url = `/hotels/${hotel.id}`;

  // Upload hotel photos

  function upload(e) {
    e.preventDefault();

    const body = new FormData(e.currentTarget);

    if (body.get("photo").size > 2 * 1024 * 1024) {
      return window.alert(
        "Choose a photo up to 2 MB."
      );
    }

    save(() =>
      api.post(url + "/photos", body)
    );
  }

  // Update amenities

  function amenities(e) {

    const list = fields(e)
      .amenities
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    save(
      () =>
        api.patch(url, {
          amenities: [...new Set(list)],
        }),
      "Hotels"
    );
  }

  // Remove hotels, rooms or photos

  function remove(path, label, target = "Manage") {

    if (window.confirm(label)) {
      save(() => api.delete(path), target);
    }
  }

  return (
    <>
      <h2>{hotel.name}</h2>

      {/* Hotel details */}

      <details>

        <summary>
          Edit hotel details
        </summary>

        <HotelForm
          hotel={hotel}
          save={save}
        />

      </details>

      {/* Room management */}

      <h3>Room types</h3>

      <details>

        <summary>
          + New room type
        </summary>

        <RoomForm
          url={url}
          save={save}
        />

      </details>

      {rooms.map((room) => (

        <details key={room.id}>

          <summary>
            #{room.id} · {room.name} · ₹
            {room.pricePerNightPaise / 100} per night
          </summary>

          <RoomForm
            room={room}
            url={url}
            save={save}
          />

          <button
            className="danger"

            onClick={() =>
              remove(
                `/rooms/${room.id}`,
                `Deactivate ${room.name}? Keep ID ${room.id} to restore it.`
              )
            }
          >
            Deactivate room
          </button>

        </details>

      ))}

      {/* Restore room */}

      <details>

        <summary>
          Restore a room by ID
        </summary>

        <form
          onSubmit={(e) => {

            const { roomId } = fields(e);

            if (
              window.confirm(
                `Reactivate room #${roomId}?`
              )
            ) {
              save(() =>
                api.patch(`/rooms/${roomId}`, {
                  isActive: true,
                })
              );
            }
          }}
        >

          <label>
            Inactive room ID

            <input
              type="number"
              name="roomId"
              min="1"
              required
            />
          </label>

          <button>
            Restore room
          </button>

        </form>

      </details>

      {/* Hotel images */}

      <h3>Photos</h3>

      <div className="bar">

        {extras.photos.map((photo) => (

          <div key={photo.id}>

            <img
              alt={hotel.name}
              src={api.getUri({
                url: `/photos/${photo.id}`,
              })}
            />

            <button
              className="danger"

              onClick={() =>
                remove(
                  url + "/photos/" + photo.id,
                  "Remove this photo?"
                )
              }
            >
              Remove
            </button>

          </div>

        ))}

      </div>

      <form onSubmit={upload}>

        <input
          name="photo"
          type="file"
          aria-label="Hotel photo"
          accept="image/jpeg,image/webp,image/png"
          required
        />

        <button>
          Upload photo
        </button>

      </form>

      {/* Amenities */}

      <h3>Amenities</h3>

      <form onSubmit={amenities}>

        <input
          name="amenities"
          aria-label="Amenities"
          placeholder="WiFi, Parking, AC"
          defaultValue={extras.amenities.join(", ")}
        />

        <button>
          Save amenities
        </button>

      </form>

      {/* Remove hotel */}

      <button
        className="danger"

        onClick={() =>
          remove(
            url,
            `Remove ${hotel.name} from listings?`,
            "Hotels"
          )
        }
      >
        Remove hotel
      </button>

    </>
  );
}