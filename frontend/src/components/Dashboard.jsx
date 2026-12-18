import { useRef, useState } from "react";

import {
  Compass,
  LayoutDashboard,
  Hotel,
  Users,
  ClipboardCheck,
  CalendarDays,
  BadgeCheck,
  LogOut,
  RefreshCw,
  X,
  Plus,
  ArrowUpRight,
  ChevronRight,
  Search
} from "lucide-react";

import api from "../services/api";

import Property, { HotelForm } from "./Property";

import "./dashboard.css";

// Indian date and currency formatting

const india = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata"
});

const money = (paise) =>
  "₹" + (Number(paise) / 100).toLocaleString("en-IN");

const date = (day) =>
  new Date(day + "T12:00:00Z").toLocaleDateString(
    "en-IN",
    {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata"
    }
  );

// Check whether a booking is eligible for cash checkout

const due = (booking, today) =>
  booking.status === "confirmed" &&
  booking.checkOut <= today &&
  !booking.payment;

// Load paginated records

async function pages(url, field) {
  const rows = new Map();

  for (let page = 1; ; page++) {
    const { data } = await api.get(url, {
      params: { page }
    });

    const batch = data[field];

    const before = rows.size;

    for (const row of batch) {
      rows.set(row.id, row);
    }

    const more =
      data.pages != null
        ? page < data.pages
        : field === "bookings" &&
          batch.length === 20;

    if (!more || before === rows.size) {
      return [...rows.values()];
    }
  }
}

// Load role-specific dashboard data

async function load(admin) {
  const jobs = {
    Bookings: pages("/bookings", "bookings"),

    ...(admin
      ? {
          Approvals: pages(
            "/hotels/pending",
            "hotels"
          ),

          Owners: api
            .get("/admin/owner-applications")
            .then(({ data }) => {
              const rows =
                data.applications ??
                data.users ??
                data.requests ??
                data;

              if (!Array.isArray(rows)) {
                throw new Error(
                  "Invalid application response"
                );
              }

              return rows;
            }),

          Stats: api
            .get("/admin/stats")
            .then(({ data }) => data.stats ?? data)
        }
      : {
          Hotels: pages("/hotels/mine", "hotels")
        })
  };

  const results = await Promise.allSettled(
    Object.values(jobs)
  );

  return Object.fromEntries(
    Object.keys(jobs).map((key, index) => [
      key,
      results[index].value
    ])
  );
}

// Payment analytics chart

function Collections({ bookings, today }) {
  const [days, setDays] = useState(7);

  const totals = {};

  for (const booking of bookings) {
    if (!booking.payment?.paidAt) {
      continue;
    }

    const key = india.format(
      new Date(booking.payment.paidAt)
    );

    totals[key] =
      (totals[key] || 0) +
      Number(
        booking.payment.amount ??
          booking.totalAmountPaise
      );
  }

  const points = Array.from(
    { length: days },
    (_, index) => {
      const day = new Date(
        today + "T12:00:00Z"
      );

      day.setUTCDate(
        day.getUTCDate() - days + index + 1
      );

      const key = india.format(day);

      return [key, totals[key] || 0];
    }
  );

  const peak = Math.max(
    1,
    ...points.map((point) => point[1])
  );

  const total = points.reduce(
    (sum, point) => sum + point[1],
    0
  );

  return (
    <section className="box">
      <div className="line">
        <h3>Payments collected</h3>

        <select
          aria-label="Collection period"
          value={days}
          onChange={(e) =>
            setDays(Number(e.target.value))
          }
        >
          <option value="7">
            Last 7 days
          </option>

          <option value="14">
            Last 14 days
          </option>
        </select>
      </div>

      <strong>{money(total)}</strong>

      <div className="plot">
        {!total && (
          <small>
            No payments recorded in this period
          </small>
        )}

        {points.map(([day, value]) => (
          <div
            key={day}
            tabIndex={0}
            aria-label={
              date(day) + " " + money(value)
            }
          >
            <i
              style={{
                height:
                  (100 * value) / peak + "%"
              }}
            />

            <span>
              {days === 7
                ? date(day)
                : day.slice(-2)}
            </span>

            <b>
              {date(day)} · {money(value)}
            </b>
          </div>
        ))}
      </div>
    </section>
  );
}

// Main dashboard component

export default function Dashboard({
  user,
  onExit
}) {
  const dialog = useRef(null);

  const admin = user.role === "admin";

  const today = india.format(new Date());

  const [data, setData] = useState({});

  const [tab, setTab] = useState("Overview");

  const [detail, setDetail] = useState(null);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [notice, setNotice] = useState("");

  const [query, setQuery] = useState("");

  const [filter, setFilter] = useState("");

  const [page, setPage] = useState(0);

  // Role-based navigation

  const tabs = [
    ["Overview", LayoutDashboard],

    ...(admin
      ? [
          ["Approvals", ClipboardCheck],
          ["Owners", Users]
        ]
      : [
          ["Hotels", Hotel],
          ["New hotel", Plus]
        ]),

    ["Bookings", CalendarDays]
  ];

  const overview = tab === "Overview";

  const booking =
    tab === "Bookings" || overview;

  const owner = tab === "Owners";

  const bookings = data.Bookings;

  const stats = data.Stats;

  const active = (b) =>
    b.status === "confirmed";

  // Booking filters

  const tests = {
    Arrivals: (b) =>
      active(b) && b.checkIn === today,

    Departures: (b) =>
      active(b) && b.checkOut === today,

    "Cash due": (b) => due(b, today)
  };

  const counts = (key) =>
    bookings?.filter(tests[key]).length;

  // Statistics cards

  const cards = admin
    ? [
        ["Users", stats?.users, Users],

        ["Hotels", stats?.hotels, Hotel],

        [
          "Bookings",
          stats?.bookings,
          CalendarDays
        ],

        [
          "Completed",
          stats?.completed,
          BadgeCheck
        ]
      ]
    : [
        [
          "Hotels",
          data.Hotels?.length,
          Hotel
        ],

        [
          "Bookings",
          bookings?.length,
          CalendarDays
        ],

        [
          "Confirmed",
          bookings?.filter(active).length,
          ClipboardCheck
        ],

        [
          "Completed",
          bookings?.filter(
            (b) => b.status === "completed"
          ).length,
          BadgeCheck
        ]
      ];

  // Quick actions

  const tasks = [
    ...(admin
      ? [
          [
            "Hotel approvals",
            data.Approvals?.length,
            "Approvals"
          ],

          [
            "Owner applications",
            data.Owners?.length,
            "Owners"
          ]
        ]
      : [
          ["Arrivals", counts("Arrivals")],

          [
            "Departures",
            counts("Departures")
          ]
        ]),

    ["Cash due", counts("Cash due")]
  ];

  // Navigate between tabs

  function go(next, mode = "") {
    setNotice("");

    setTab(next);

    setFilter(mode);

    setQuery("");

    setPage(0);

    setError("");

    dialog.current.scrollTop = 0;
  }

  // Centralized request handling

  async function run(work) {
    if (busy) return;

    setBusy(true);

    setNotice("");

    setError("");

    try {
      await work();
    } catch (e) {
      setError(
        e.response?.data?.message ||
          e.message ||
          "Request failed"
      );
    } finally {
      setBusy(false);
    }
  }

  // Refresh dashboard information

  async function refresh() {
    setData(await load(admin));

    setPage(0);
  }

  // Load selected hotel management data

  async function manage(id) {
    const url = "/hotels/" + id;

    const [hotel, rooms, extras] =
      await Promise.all([
        api.get(url),

        api.get(url + "/rooms"),

        api.get(url + "/extras")
      ]);

    setDetail({
      hotel: hotel.data.hotel,

      rooms: rooms.data.rooms,

      extras: extras.data,

      rev: (detail?.rev || 0) + 1
    });

    go("Manage");
  }

  // Save changes and refresh relevant information

  function save(action, target = tab) {
    return run(async () => {
      await action();

      if (target === "Manage") {
        try {
          await manage(detail.hotel.id);
        } catch {
          go("Hotels");

          setError(
            "Saved. Reopen the hotel to refresh."
          );
        }
      } else {
        await refresh();

        if (target !== tab) {
          go(target);
        }
      }

      setNotice("Changes saved.");
    });
  }

  // Render individual records

  function row(item) {
    const person = item.user || item;

    const id = owner
      ? item.userId ?? person.id ?? item.id
      : item.id;

    const name = booking
      ? item.room?.hotel?.name ||
        "Booking #" + id
      : owner
        ? person.name || "User #" + id
        : item.name;

    const sub = booking
      ? "#" +
        id +
        " · " +
        (item.room?.name || "Room")
      : owner
        ? person.email
        : [
            item.address,
            item.city,
            item.state
          ]
            .filter(Boolean)
            .join(", ");

    // Admin decisions

    function decide(status) {
      const url = owner
        ? "/admin/owner-applications/" + id
        : "/hotels/" + id + "/status";

      const confirmed = window.confirm(
        "Mark " + name + " as " + status + "?"
      );

      if (confirmed) {
        save(() => api.patch(url, { status }));
      }
    }

    return (
      <div className="entry" key={id}>
        <div>
          <b>{name}</b>

          <small>{sub}</small>
        </div>

        {booking ? (
          <>
            <div>
              {date(item.checkIn)}
              {" – "}
              {date(item.checkOut)}

              <small>
                {item.roomsBooked} room
                {item.roomsBooked !== 1 && "s"}
                {" · "}
                {item.guests} guest
                {item.guests !== 1 && "s"}
              </small>
            </div>

            <div>
              <b>
                {money(item.totalAmountPaise)}
              </b>

              <small>
                {item.payment?.paidAt
                  ? "Paid"
                  : item.status === "cancelled"
                    ? "No charge"
                    : item.payment
                      ? "Pending"
                      : "Unpaid"}
              </small>
            </div>

            <span
              className={"pill " + item.status}
            >
              {item.status}
            </span>

            {!overview && due(item, today) && (
              <button
                onClick={() => {
                  const confirmed =
                    window.confirm(
                      "Confirm you received " +
                        money(
                          item.totalAmountPaise
                        ) +
                        " in cash for booking #" +
                        id +
                        " and complete checkout?"
                    );

                  if (confirmed) {
                    save(() =>
                      api.post(
                        "/bookings/" +
                          id +
                          "/checkout",
                        {
                          method: "cash"
                        }
                      )
                    );
                  }
                }}
              >
                Record cash
              </button>
            )}
          </>
        ) : admin ? (
          <>
            <button
              className="danger"
              onClick={() => decide("rejected")}
            >
              Reject
            </button>

            <button
              onClick={() => decide("approved")}
            >
              Approve
            </button>
          </>
        ) : (
          <>
            <span
              className={"pill " + item.status}
            >
              {item.status}
            </span>

            {item.status === "approved" && (
              <button
                onClick={() =>
                  run(() => manage(id))
                }
              >
                Manage hotel
              </button>
            )}
          </>
        )}
      </div>
    );
  }

  // Search and filter records

  const list = booking
    ? bookings
    : data[tab];

  const rows = (list || []).filter((record) => {
    const fields = [
      record.id,

      record.name,

      record.email,

      record.city,

      record.user?.name,

      record.user?.email,

      record.room?.name,

      record.room?.hotel?.name,

      record.checkIn,

      record.checkOut
    ];

    const matchesSearch = fields
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());

    const matchesFilter =
      !filter ||
      (tests[filter]
        ? tests[filter](record)
        : record.status === filter);

    return matchesSearch && matchesFilter;
  });

  const missing = Object.keys(data).filter(
    (key) => !data[key]
  );

  const editor =
    tab === "Manage" || tab === "New hotel";

  return (
    <>
      {/* Main website navigation */}

      <nav>
        <a className="brand" href="#">
          <Compass />

          Stay<span>Trail</span>
        </a>

        <button
          onClick={() => {
            dialog.current.showModal();

            go("Overview");

            run(refresh);
          }}
        >
          <LayoutDashboard size={18} />

          {admin ? "Admin" : "Owner"} dashboard
        </button>
      </nav>

      {/* Full-screen dashboard */}

      <dialog
        className="desk"
        ref={dialog}
        aria-label="Management dashboard"
        onCancel={(e) => {
          if (busy) {
            e.preventDefault();
          }
        }}
        onClose={() => setData({})}
      >
        <fieldset disabled={busy}>
          {/* Sidebar */}

          <aside>
            <div className="brand">
              <Compass />

              Stay<span>Trail</span>
            </div>

            <div className="menu">
              {tabs.map(([name, Icon]) => (
                <button
                  key={name}
                  aria-current={
                    tab === name ||
                    (tab === "Manage" &&
                      name === "Hotels")
                  }
                  onClick={() => go(name)}
                >
                  <Icon />

                  {name}
                </button>
              ))}
            </div>

            <div className="profile">
              <b>{user.name}</b>

              <button
                onClick={() =>
                  run(async () => {
                    await api.post(
                      "/auth/logout"
                    );

                    dialog.current.close();

                    onExit();
                  })
                }
              >
                <LogOut />

                Sign out
              </button>
            </div>
          </aside>

          {/* Dashboard content */}

          <div className="work">
            <header className="line">
              <div>
                <small>
                  {admin
                    ? "ADMIN"
                    : "HOTEL OWNER"}
                  {" · "}
                  {date(today)} IST
                </small>

                <h2>
                  {tab === "Manage"
                    ? "Manage hotel"
                    : tab}
                </h2>
              </div>

              {!editor && (
                <button
                  className="light"
                  aria-label="Refresh dashboard"
                  onClick={() => run(refresh)}
                >
                  <RefreshCw />
                </button>
              )}

              <button
                className="light"
                aria-label="Close dashboard"
                onClick={() =>
                  dialog.current.close()
                }
              >
                <X />
              </button>
            </header>

            {/* Status messages */}

            {busy && (
              <p role="status">
                Updating dashboard…
              </p>
            )}

            {notice && !error && (
              <p role="status">{notice}</p>
            )}

            {error && (
              <p role="alert">{error}</p>
            )}

            {!!missing.length && !editor && (
              <p role="alert">
                Could not load{" "}
                {missing.join(", ")}.
                Use refresh to retry.
              </p>
            )}

            {/* Overview section */}

            {overview && (
              <>
                <div className="metrics">
                  {cards.map(
                    ([title, value, Icon]) => (
                      <div
                        className="box"
                        key={title}
                      >
                        <Icon />

                        <small>{title}</small>

                        <strong>
                          {value ?? "—"}
                        </strong>
                      </div>
                    )
                  )}
                </div>

                <div className="split">
                  {bookings ? (
                    <Collections
                      bookings={bookings}
                      today={today}
                    />
                  ) : (
                    <div className="box">
                      Payment data unavailable
                    </div>
                  )}

                  <section className="box tasks">
                    <h3>
                      {admin
                        ? "Review queue"
                        : "Front desk today"}
                    </h3>

                    {tasks.map(
                      ([name, count, target]) => (
                        <button
                          key={name}
                          onClick={() =>
                            go(
                              target || "Bookings",
                              target ? "" : name
                            )
                          }
                        >
                          {name}

                          <b>{count ?? "—"}</b>

                          <ChevronRight />
                        </button>
                      )
                    )}
                  </section>
                </div>
              </>
            )}

            {/* Hotel and room management */}

            {editor ? (
              <section className="box edit">
                <button
                  className="light"
                  onClick={() => go("Hotels")}
                >
                  ← My hotels
                </button>

                {tab === "Manage" ? (
                  <Property
                    key={detail.rev}
                    {...detail}
                    save={save}
                  />
                ) : (
                  <HotelForm save={save} />
                )}
              </section>
            ) : (
              <section className="box records">
                <div className="line">
                  {overview ? (
                    <>
                      <h3>Recent bookings</h3>

                      <button
                        className="light"
                        onClick={() =>
                          go("Bookings")
                        }
                      >
                        View all
                        <ArrowUpRight />
                      </button>
                    </>
                  ) : (
                    <>
                      <label>
                        <Search />

                        <input
                          placeholder="Search records"
                          aria-label="Search records"
                          value={query}
                          onChange={(e) => {
                            setQuery(
                              e.target.value
                            );

                            setPage(0);
                          }}
                        />
                      </label>

                      {booking && (
                        <select
                          aria-label="Filter bookings"
                          value={filter}
                          onChange={(e) => {
                            setFilter(
                              e.target.value
                            );

                            setPage(0);
                          }}
                        >
                          <option value="">
                            All bookings
                          </option>

                          {[
                            "confirmed",
                            "completed",
                            "cancelled",
                            ...Object.keys(tests)
                          ].map((status) => (
                            <option
                              key={status}
                              value={status}
                            >
                              {status}
                            </option>
                          ))}
                        </select>
                      )}
                    </>
                  )}
                </div>

                {list && !rows.length && (
                  <p>No matching records.</p>
                )}

                {rows
                  .slice(
                    page * 8,
                    page * 8 +
                      (overview ? 4 : 8)
                  )
                  .map(row)}

                {/* Pagination */}

                {!overview && rows.length > 8 && (
                  <div className="line">
                    <button
                      disabled={!page}
                      onClick={() =>
                        setPage(page - 1)
                      }
                    >
                      Previous
                    </button>

                    {page + 1}
                    {" / "}
                    {Math.ceil(rows.length / 8)}

                    <button
                      disabled={
                        (page + 1) * 8 >=
                        rows.length
                      }
                      onClick={() =>
                        setPage(page + 1)
                      }
                    >
                      Next
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        </fieldset>
      </dialog>
    </>
  );
}