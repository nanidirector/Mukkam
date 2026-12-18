import { useEffect, useRef, useState } from "react";
import api from "../services/api";
import { BookingHistory } from "./Bookings";
import Dashboard from "./Dashboard";
// Role-based menus

const menus = {
  customer: {
    title: "My bookings",
    path: "/bookings",
    key: "bookings",
  },

  owner: {
    title: "My hotels",
    path: "/hotels/mine",
    key: "hotels",
  },

  admin: {
    title: "Pending hotels",
    path: "/hotels/pending",
    key: "hotels",
  },
};

export default function Navbar() {
  const dialog = useRef(null);

  const [user, setUser] = useState(null);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [items, setItems] = useState([]);

  const menu = menus[user?.role];

  // Check whether the user is already logged in

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    api
      .get("/auth/me", { signal })
      .then((res) => {
        if (!signal.aborted) {
          setUser(res.data.user);
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          setUser(null);
        }
      })
      .finally(() => {
        if (!signal.aborted) {
          setBusy(false);
        }
      });

    return () => controller.abort();
  }, []);

  // Clear account information

  function clearSession() {
    setUser(null);
    setItems([]);
    setRegister(false);
  }

  // Open login or account dashboard

  async function openAccount() {
    setMessage("");
    setRegister(false);
    setItems([]);

    dialog.current.showModal();

    if (!menu) return;

    setBusy(true);

    try {
      const { data } = await api.get(menu.path);

      if (!Array.isArray(data[menu.key])) {
        throw new Error();
      }

      setItems(data[menu.key]);
    } catch (err) {
      if (err.response?.status === 401) {
        clearSession();

        setMessage("Session expired. Sign in again.");
      } else {
        setMessage(
          err.response?.data?.message ||
            "Could not load your account."
        );
      }
    } finally {
      setBusy(false);
    }
  }

  // Register and Login

  async function submit(e) {
    e.preventDefault();

    const form = e.currentTarget;

    const body = Object.fromEntries(
      new FormData(form)
    );

    body.email = body.email.trim();

    setMessage("");
    setBusy(true);

    try {
      if (register) {
        body.name = body.name.trim();

        await api.post("/auth/register", body);

        form.reset();

        setRegister(false);

        setMessage(
          "Account created. Sign in with your new password."
        );
      } else {
        await api.post("/auth/login", body);

        const { data } = await api.get("/auth/me");

        if (!data.user) {
          throw new Error();
        }

        setUser(data.user);

        form.reset();

        dialog.current.close();
      }
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          "Request failed. Check your connection and try again."
      );
    } finally {
      setBusy(false);
    }
  }

  // Logout

  async function logout() {
    setBusy(true);

    try {
      await api.post("/auth/logout", {});
    } catch (err) {
      if (err.response?.status !== 401) {
        setMessage("Sign out failed. Please try again.");
        return;
      }
    } finally {
      setBusy(false);
    }

    clearSession();

    dialog.current.close();
  }
if (
  user?.role === "owner" ||
  user?.role === "admin"
) {

  return (
    <Dashboard
      user={user}
      onExit={clearSession}
    />
  );

}
  return (
    <>
      {/* Navigation Bar */}

      <nav>
        <a className="brand" href="#">
          Stay<span>Trail</span>
        </a>

        <a className="explore" href="#hotels">
          Explore hotels ↓
        </a>

        <button
          onClick={openAccount}
          disabled={busy}
        >
          {busy
            ? "Loading…"
            : menu?.title || (user ? "Account" : "Sign in")}
        </button>
      </nav>

      {/* Account Popup */}

      <dialog
        ref={dialog}
        className="account"
        aria-labelledby="account-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={(e) => {
          e.currentTarget.querySelector("form")?.reset();
          setItems([]);
        }}
      >

        <button
          className="close"
          aria-label="Close"
          disabled={busy}
          onClick={() => dialog.current.close()}
        >
          ×
        </button>

        <h2 id="account-title">
          {user
            ? menu?.title || "Account"
            : register
            ? "Create account"
            : "Sign in"}
        </h2>

        {message && (
          <p role="status">{message}</p>
        )}

        {/* Logged-in Account */}

        {user ? (
          <>
            <p>
              {user.name} · {user.role}
            </p>

            {busy && <p>Loading…</p>}

            {!busy && !message && !items.length && (
              <p>Nothing here yet.</p>
            )}

           {user.role === "customer" ? (

  items.length > 0 && (

    <BookingHistory
      items={items}
      setItems={setItems}
      busy={busy}
      setBusy={setBusy}

      onExpired={() => {
        clearSession();

        setMessage(
          "Session expired. Sign in again."
        );
      }}
    />

  )

) : (

  items.map((item) => (

    <div
      className="account-row"
      key={item.id}
    >

      <b>
        {item.name} · {item.city}
      </b>

      <p>{item.status}</p>

    </div>

  ))

)}
            <button
              disabled={busy}
              onClick={logout}
            >
              Sign out
            </button>
          </>
        ) : (

          /* Login and Registration Form */

          <form
            key={String(register)}
            onSubmit={submit}
          >

            {register && (
              <label>
                Full name

                <input
                  name="name"
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label>
              Email

              <input
                type="email"
                name="email"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Password

              <input
                type="password"
                name="password"
                required
                minLength={register ? 15 : undefined}
                autoComplete={
                  register
                    ? "new-password"
                    : "current-password"
                }
              />
            </label>

            {register && (
              <small>
                Use at least 15 characters.
              </small>
            )}

            <button disabled={busy}>
              {busy
                ? "Please wait…"
                : register
                ? "Create account"
                : "Sign in"}
            </button>

            <button
              type="button"
              className="switch"
              disabled={busy}
              onClick={() => {
                setMessage("");
                setRegister(!register);
              }}
            >
              {register
                ? "Already registered? Sign in"
                : "Create a new account"}
            </button>

          </form>
        )}

      </dialog>
    </>
  );
}