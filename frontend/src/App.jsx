import { useEffect, useState } from "react";

import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  Search,
  Star,
  Users,
  Minus,
  Plus
} from "lucide-react";

import Navbar from "./components/Navbar";
import HotelDetails from "./components/HotelDetails";
import api from "./services/api";

const cities = {
  Udaipur: "1784620434437-8b33a3d62638",
  Pune: "1774069129040-05a274355383",
  Hyderabad: "1657981630164-769503f3a9a8",
  Jaipur: "1769488150973-88db06e414e1",
  Mumbai: "1595658658481-d53d3f999875",
  Goa: "1614082242765-7c98ca0f3df3"
};

function photo(city, width) {
  return `https://images.unsplash.com/photo-${cities[city]}?auto=format&fit=crop&w=${width}&q=82`;
}

function nextDay(day) {
  if (!day) return "";

  const date = new Date(day + "T00:00:00Z");

  date.setUTCDate(date.getUTCDate() + 1);

  return date.toISOString().slice(0, 10);
}

async function catalog(signal) {
  const hotels = [];

  let page = 1;

  while (true) {
    const { data } = await api.get("/hotels", {
      params: { page },
      signal
    });

    const batch = await Promise.all(
      data.hotels.map(async (hotel) => {
        const url = "/hotels/" + hotel.id;

        const [extra, rooms] = await Promise.allSettled([
          api.get(url + "/extras", { signal }),
          api.get(url + "/rooms", { signal })
        ]);

        const info = extra.value?.data;

        const photos = (info?.photos || []).map((p) =>
          api.getUri({
            url: "/photos/" + p.id
          })
        );

        const city = Object.keys(cities).find(
          (c) => c.toLowerCase() === hotel.city.toLowerCase()
        );

        return {
          ...hotel,
          url,
          photos,
          cover: photos[0] || (city && photo(city, 800)),
          amenities: info?.amenities || [],
          rating: Number(info?.rating || 0),
          rooms: rooms.value?.data.rooms
        };
      })
    );

    hotels.push(...batch);

    if (!batch.length || page >= (data.pages || 1)) {
      return hotels;
    }

    page++;
  }
}

export default function App() {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata"
  });

  const [form, setForm] = useState({
    city: "",
    checkIn: nextDay(today),
    checkOut: nextDay(nextDay(today)),
    guests: 2,
    roomsBooked: 1
  });

  const [trip, setTrip] = useState(form);
  const [list, setList] = useState(null);
  const [reload, setReload] = useState(0);
  const [slide, setSlide] = useState(0);
  const [hotel, setHotel] = useState(null);
  const [filter, setFilter] = useState({});

  const [saved, setSaved] = useState(() => {
    try {
      const ids = JSON.parse(
        localStorage.getItem("staytrail:saved")
      );

      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const controller = new AbortController();

    catalog(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setList(rows);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setList(false);
        }
      });

    return () => controller.abort();
  }, [reload]);

  function heart(id) {
    const ids = saved.includes(id)
      ? saved.filter((item) => item !== id)
      : [...saved, id];

    setSaved(ids);

    try {
      localStorage.setItem(
        "staytrail:saved",
        JSON.stringify(ids)
      );
    } catch {
      // Saved stays still work during this session.
    }
  }

  function search(city, onlySaved = false) {
    const next = {
      ...form,
      city: city.trim()
    };

    if (!next.checkIn || next.checkIn < today) {
      next.checkIn = today;
    }

    if (!next.checkOut || next.checkOut <= next.checkIn) {
      next.checkOut = nextDay(next.checkIn);
    }

    setForm(next);
    setTrip(next);

    if (list === false) {
      setList(null);
      setReload(reload + 1);
    }

    setFilter({ onlySaved });

    requestAnimationFrame(() => {
      document.getElementById("hotels")?.scrollIntoView();
    });
  }

  const date = (day) =>
    new Date(day + "T00:00:00").toLocaleDateString(
      "en-IN",
      {
        day: "numeric",
        month: "short"
      }
    );

  const summary =
    `${date(trip.checkIn)} – ${date(trip.checkOut)}` +
    ` · ${trip.guests} guest${trip.guests > 1 ? "s" : ""}` +
    ` · ${trip.roomsBooked} room${trip.roomsBooked > 1 ? "s" : ""}`;

  const places = ["Udaipur", "Goa", "Pune"];
  const scene = places[slide];

  const all = list || [];

  const amenities = [
    ...new Set(all.flatMap((h) => h.amenities))
  ].sort();

  const matches = all
    .map((h) => {
      const prices = h.rooms
        ?.filter(
          (room) =>
            room.maxGuests * trip.roomsBooked >= trip.guests
        )
        .map((room) => room.pricePerNightPaise / 100)
        .filter(Number.isFinite);

      return {
        ...h,
        rate: prices?.length ? Math.min(...prices) : null
      };
    })
    .filter(
      (h) =>
        [h.name, h.city, h.state].some((value) =>
          value?.toLowerCase().includes(
            trip.city.toLowerCase()
          )
        ) &&
        (!filter.onlySaved || saved.includes(h.id)) &&
        (!filter.budget ||
          (h.rate !== null &&
            h.rate <= Number(filter.budget))) &&
        (!filter.rating ||
          h.rating >= Number(filter.rating)) &&
        (!filter.feature ||
          h.amenities.includes(filter.feature))
    );

  if (filter.sort === "price") {
    matches.sort(
      (a, b) =>
        (a.rate ?? Infinity) - (b.rate ?? Infinity)
    );
  }

  if (filter.sort === "rating") {
    matches.sort((a, b) => b.rating - a.rating);
  }

  function select(key, label, options) {
    return (
      <select
        aria-label={label}
        value={filter[key] || ""}
        onChange={(e) =>
          setFilter({
            ...filter,
            [key]: e.target.value
          })
        }
      >
        <option value="">{label}</option>

        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    );
  }

  return (
    <main>
      <Navbar onSaved={() => search("", true)} />

      {/* Hero banner */}

      <section
        className="hero"
        style={{
          backgroundImage: `url("${photo(scene, 1920)}")`
        }}
      >
        <div className="intro">
          <small>DISCOVER INDIA</small>

          <h1>
            Find your next
            <em>escape.</em>
          </h1>

          <p>
            From city weekends to slow mornings by the lake.
          </p>
        </div>

        <div className="scenes">
          <button onClick={() => search(scene)}>
            <MapPin size={16} />
            {scene}
          </button>

          <button
            aria-label="Previous photo"
            onClick={() =>
              setSlide(
                (slide + places.length - 1) % places.length
              )
            }
          >
            <ChevronLeft />
          </button>

          <button
            aria-label="Next photo"
            onClick={() =>
              setSlide((slide + 1) % places.length)
            }
          >
            <ChevronRight />
          </button>
        </div>
      </section>

      {/* Search bar */}

      <form
        className="finder"
        onSubmit={(e) => {
          e.preventDefault();
          search(form.city);
        }}
      >
        <label>
          <MapPin />
          Destination

          <input
            placeholder="City or hotel"
            list="cities"
            value={form.city}
            onChange={(e) =>
              setForm({
                ...form,
                city: e.target.value
              })
            }
          />

          <datalist id="cities">
            {[...new Set(all.map((h) => h.city))].map(
              (city) => (
                <option key={city} value={city} />
              )
            )}
          </datalist>
        </label>

        <label>
          <CalendarDays />
          Check-in

          <input
            type="date"
            required
            min={today}
            value={form.checkIn}
            onChange={(e) => {
              const day = e.target.value;

              setForm({
                ...form,
                checkIn: day,
                checkOut:
                  day >= form.checkOut
                    ? nextDay(day)
                    : form.checkOut
              });
            }}
          />
        </label>

        <label>
          <CalendarDays />
          Check-out

          <input
            type="date"
            required
            min={nextDay(form.checkIn)}
            value={form.checkOut}
            onChange={(e) =>
              setForm({
                ...form,
                checkOut: e.target.value
              })
            }
          />
        </label>

        <details
          className="party"
          onBlur={(e) => {
            if (
              e.relatedTarget &&
              !e.currentTarget.contains(e.relatedTarget)
            ) {
              e.currentTarget.open = false;
            }
          }}
        >
          <summary>
            <Users />
            Travellers

            <span>
              {form.guests} guest
              {form.guests !== 1 && "s"}
              {" · "}
              {form.roomsBooked} room
              {form.roomsBooked !== 1 && "s"}
            </span>
          </summary>

          <div>
            {["guests", "roomsBooked"].map((key) => {
              const name =
                key === "guests" ? "Guests" : "Rooms";

              return (
                <div className="stepper" key={key}>
                  <b>{name}</b>

                  <button
                    type="button"
                    aria-label={"Fewer " + name}
                    disabled={
                      form[key] <=
                      (key === "guests"
                        ? form.roomsBooked
                        : 1)
                    }
                    onClick={() =>
                      setForm({
                        ...form,
                        [key]: form[key] - 1
                      })
                    }
                  >
                    <Minus />
                  </button>

                  {form[key]}

                  <button
                    type="button"
                    aria-label={"More " + name}
                    disabled={
                      key === "roomsBooked" &&
                      form[key] >= form.guests
                    }
                    onClick={() =>
                      setForm({
                        ...form,
                        [key]: form[key] + 1
                      })
                    }
                  >
                    <Plus />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.closest("details").open =
                  false;
              }}
            >
              Done
            </button>
          </div>
        </details>

        <button className="search" type="submit">
          <Search size={20} />
          Search
        </button>
      </form>

      {/* Destinations */}

      <section id="destinations">
        <div className="heading">
          <h2>Explore by destination</h2>

          <button
            className="plain"
            onClick={() => search("")}
          >
            All stays
            <ArrowUpRight size={18} />
          </button>
        </div>

        <div className="cities">
          {[
            "Pune",
            "Hyderabad",
            "Jaipur",
            "Mumbai",
            "Goa"
          ].map((city) => (
            <button
              key={city}
              onClick={() => search(city)}
            >
              <img
                src={photo(city, 640)}
                alt=""
                loading="lazy"
              />

              <span>{city}</span>

              <ArrowUpRight size={19} />
            </button>
          ))}
        </div>
      </section>

      {/* Hotel results */}

      <section id="hotels">
        <h2>
          {filter.onlySaved
            ? "Saved stays"
            : trip.city
              ? `Stays matching “${trip.city}”`
              : "Explore stays"}
        </h2>

        <p>{summary}</p>

        <div className="filters">
          {select(
            "budget",
            "Nightly price",
            [1500, 2500, 5000, 10000].map((n) => [
              n,
              "Up to ₹" + n
            ])
          )}

          {select("rating", "Guest rating", [
            [3, "3+ stars"],
            [4, "4+ stars"],
            [4.5, "4.5+ stars"]
          ])}

          {select(
            "feature",
            "Amenities",
            amenities.map((item) => [item, item])
          )}

          {select("sort", "Sort by", [
            ["price", "Lowest price"],
            ["rating", "Top rated"]
          ])}

          <button
            className="plain"
            onClick={() => search("")}
          >
            Reset all
          </button>
        </div>

        {list === null ? (
          <div className="cards" aria-label="Loading hotels">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" />
            ))}
          </div>
        ) : list === false ? (
          <button
            onClick={() =>
              search(trip.city, filter.onlySaved)
            }
          >
            Could not load hotels. Retry
          </button>
        ) : matches.length === 0 ? (
          <div className="empty">
            <p>
              {filter.onlySaved
                ? "No saved stays match. Use the heart on a hotel to save it here."
                : "No hotels match your search yet."}
            </p>

            <button onClick={() => search("")}>
              Show all hotels
            </button>
          </div>
        ) : (
          <div className="cards">
            {matches.map((h) => (
              <article key={h.id} className="stay">
                <div className="picture">
                  {h.cover && (
                    <img
                      src={h.cover}
                      loading="lazy"
                      alt={h.name}
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                  )}

                  {!h.photos.length && (
                    <small>
                      {h.cover
                        ? h.city + " · City view"
                        : "No photo yet"}
                    </small>
                  )}

                  <button
                    aria-label={"Save " + h.name}
                    aria-pressed={saved.includes(h.id)}
                    onClick={() => heart(h.id)}
                  >
                    <Heart
                      size={20}
                      fill={
                        saved.includes(h.id)
                          ? "currentColor"
                          : "none"
                      }
                    />
                  </button>
                </div>

                <div className="copy">
                  <div className="between">
                    <span>
                      <MapPin size={15} />
                      {" "}
                      {h.city}, {h.state}
                    </span>

                    {h.rating > 0 && (
                      <b>
                        <Star
                          size={15}
                          fill="currentColor"
                        />
                        {" "}
                        {h.rating.toFixed(1)}
                      </b>
                    )}
                  </div>

                  <h3>{h.name}</h3>

                  <p>
                    {h.amenities.slice(0, 3).join(" · ") ||
                      "Pay at hotel"}
                  </p>

                  <div className="between">
                    <div>
                      {h.rate !== null ? (
                        <>
                          From{" "}
                          <strong>
                            ₹{h.rate.toLocaleString("en-IN")}
                          </strong>

                          <small> / room / night</small>
                        </>
                      ) : (
                        "Check rates"
                      )}
                    </div>

                    <button onClick={() => setHotel(h)}>
                      View stay
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {hotel && (
        <HotelDetails
          hotel={hotel}
          trip={trip}
          summary={summary}
          close={() => setHotel(null)}
        />
      )}

      <footer>
        <span>StayTrail · India</span>

        <a href="#">Back to top ↑</a>
      </footer>
    </main>
  );
}