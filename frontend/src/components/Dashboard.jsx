import { useRef, useState } from "react";

import api from "../services/api";

import Property, { HotelForm } from "./Property";

import "./dashboard.css";

export default function Dashboard({ user, onExit }) {

  const dialog = useRef(null);

  const admin = user.role === "admin";

  // Role-based dashboard tabs

  const tabs = admin
    ? [
        "Overview",
        "Approvals",
        "Owners",
        "Bookings",
      ]
    : [
        "Hotels",
        "New hotel",
        "Bookings",
      ];

  // Backend API routes

  const routes = {
    Overview: "/admin/stats",
    Approvals: "/hotels/pending",
    Owners: "/admin/owner-applications",
    Hotels: "/hotels/mine",
    Bookings: "/bookings",
  };

  const [screen, setScreen] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const { tab, page, data, id } = screen;

  const today = new Date().toLocaleDateString(
    "sv-SE",
    {
      timeZone: "Asia/Kolkata",
    }
  );

  // Load dashboard data

  async function show(
    next,
    n = 1,
    hotelId,
    write
  ) {

    if (busy) return;

    setBusy(true);
    setMessage("");

    dialog.current.scrollTop = 0;

    let saved = false;

    try {

      // Logout

      if (next === "Exit") {

        await api.post("/auth/logout", {});

        return onExit();
      }

      // Execute create, update or delete requests

      if (write) {
        await write();
        saved = true;
      }

      let result = {};

      // Load hotel management data

      if (next === "Manage") {

        const url = `/hotels/${hotelId}`;

        const [hotel, rooms, extras] =
          await Promise.all([

            api.get(url),

            api.get(url + "/rooms"),

            api.get(url + "/extras"),

          ]);

        result = {
          hotel: hotel.data.hotel,
          rooms: rooms.data.rooms,
          extras: extras.data,
        };

      } else if (routes[next]) {

        const paged = [
          "Hotels",
          "Approvals",
          "Bookings",
        ].includes(next);

        const res = await api.get(
          routes[next],

          paged
            ? { params: { page: n } }
            : {}
        );

        result = res.data;
      }

      setScreen((previous) => ({
        tab: next,
        page: n,
        id: hotelId,
        data: result,
        rev: (previous.rev || 0) + 1,
      }));

      if (saved) {
        setMessage("Changes saved.");
      }

    } catch (err) {

      if (err.response?.status === 401) {
        return onExit();
      }

      if (saved) {
        setScreen({});
      }

      setMessage(
        saved
          ? "Saved. Reopen the tab to refresh."
          : err.response?.data?.message ||
            "Request failed. Refresh before retrying."
      );

    } finally {

      setBusy(false);

    }
  }

  // Save changes and refresh the dashboard

  function save(action, target = tab) {

    show(
      target,
      target === tab ? page : 1,
      id,
      action
    );
  }

  // Admin approval and rejection

  function decide(url, name, status) {

    if (
      window.confirm(
        `Set ${name} to ${status}?`
      )
    ) {

      save(() =>
        api.patch(url, { status })
      );

    }
  }

  const rows =
    tab === "Owners"
      ? data.applications ??
        data.users ??
        data.requests ??
        data
      : data?.bookings ?? data?.hotels;

  return (
    <>

      {/* Navigation */}

      <nav>

        <a className="brand" href="#">
          Stay<span>Trail</span>
        </a>

        <button
          onClick={() => {

            dialog.current.showModal();

            show(tabs[0]);

          }}
        >

          {admin ? "Admin" : "Owner"} dashboard

        </button>

      </nav>

      {/* Dashboard */}

      <dialog
        className="desk"
        ref={dialog}
        aria-label="Management dashboard"

        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}

        onClose={() => setScreen({})}
      >

        <fieldset disabled={busy}>

          {/* Dashboard header */}

          <div className="bar">

            <b>
              {user.name} · {admin ? "Admin" : "Owner"}
            </b>

            <button
              onClick={() => show("Exit")}
            >
              Sign out
            </button>

            <button
              onClick={() => dialog.current.close()}
            >
              Close
            </button>

          </div>

          {/* Navigation tabs */}

          <div className="tabs">

            {tabs.map((item) => (

              <button
                key={item}
                aria-pressed={item === tab}
                onClick={() => show(item)}
              >
                {item}
              </button>

            ))}

          </div>

          {/* Loading and error messages */}

          <div role="status">

            {busy ? "Working…" : message}

          </div>

          {/* Admin statistics */}

          {tab === "Overview" && (

            <div className="metrics">

              {[
                "users",
                "hotels",
                "bookings",
                "completed",
              ].map((key) => (

                <div key={key}>

                  {key}

                  <h2>
                    {(data.stats ?? data)[key] ?? "—"}
                  </h2>

                </div>

              ))}

            </div>

          )}

          {/* New Hotel */}

          {tab === "New hotel" && (

            <HotelForm save={save} />

          )}

          {/* Manage existing hotel */}

          {tab === "Manage" && (

            <Property
              key={screen.rev}
              {...data}
              save={save}
            />

          )}

          {/* Validate owner application response */}

          {tab === "Owners" &&
            !Array.isArray(rows) && (

              <p>Unexpected owner list format.</p>

            )}

          {/* Hotel, owner and booking records */}

          {Array.isArray(rows) && (

            <>

              {!rows.length && (
                <p>No records on this page.</p>
              )}

              {rows.map((row) => {

                // Booking management

                if (tab === "Bookings") {

                  const amount = (
                    Number(row.totalAmountPaise) / 100
                  ).toLocaleString("en-IN");

                  return (

                    <div
                      className="panel"
                      key={row.id}
                    >

                      <b>
                        #{row.id} ·{" "}
                        {row.room?.hotel?.name} ·{" "}
                        {row.room?.name}
                      </b>

                      <p>
                        {row.checkIn} → {row.checkOut}
                        {" "}· Rooms {row.roomsBooked}
                        {" "}· Guests {row.guests}
                      </p>

                      <p>
                        ₹{amount} · {row.status}

                        {row.payment?.paidAt &&
                          " · Paid"}
                      </p>

                      {/* Cash checkout */}

                      {row.status === "confirmed" &&
                        row.checkOut <= today &&
                        !row.payment && (

                          <button

                            onClick={() => {

                              const confirmed =
                                window.confirm(
                                  `Received ₹${amount} in cash for booking #${row.id}?`
                                );

                              if (confirmed) {

                                save(() =>
                                  api.post(
                                    `/bookings/${row.id}/checkout`,
                                    {
                                      method: "cash",
                                    }
                                  )
                                );

                              }
                            }}
                          >

                            Record cash payment

                          </button>

                        )}

                    </div>

                  );
                }

                // Hotel and owner management

                const applicant = tab === "Owners";

                const person = row.user ?? row;

                const name = applicant
                  ? person.email ||
                    person.name ||
                    `User #${row.userId ?? person.id}`
                  : row.name;

                const key = applicant
                  ? row.userId ??
                    row.user?.id ??
                    row.id
                  : row.id;

                const url = applicant
                  ? `/admin/owner-applications/${key}`
                  : `/hotels/${key}/status`;

                return (

                  <div
                    className="panel"
                    key={key}
                  >

                    <b>{name}</b>

                    <p>

                      {applicant
                        ? person.name
                        : [
                            row.city,
                            row.state,
                            row.status,
                          ].join(" · ")}

                    </p>

                    {admin ? (

                      <div className="bar">

                        <button

                          onClick={() =>
                            decide(
                              url,
                              name,
                              "approved"
                            )
                          }

                        >
                          Approve
                        </button>

                        <button
                          className="danger"

                          onClick={() =>
                            decide(
                              url,
                              name,
                              "rejected"
                            )
                          }

                        >
                          Reject
                        </button>

                      </div>

                    ) : (

                      row.status === "approved" && (

                        <button

                          onClick={() =>
                            show(
                              "Manage",
                              1,
                              row.id
                            )
                          }

                        >
                          Manage hotel
                        </button>

                      )

                    )}

                  </div>

                );

              })}

              {/* Pagination */}

              {tab !== "Owners" && (

                <div className="bar">

                  <button

                    disabled={page <= 1}

                    onClick={() =>
                      show(tab, page - 1)
                    }

                  >

                    Previous

                  </button>

                  Page {page}

                  <button

                    disabled={
                      !rows.length ||
                      page >= (data.pages ?? Infinity)
                    }

                    onClick={() =>
                      show(tab, page + 1)
                    }

                  >

                    Next

                  </button>

                </div>

              )}

            </>

          )}

        </fieldset>

      </dialog>

    </>
  );
}