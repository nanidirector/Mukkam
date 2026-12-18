import {
  useEffect,
  useRef,
  useState,
} from "react";
import { Compass, Heart, UserRound } from "lucide-react";
import api from "../services/api";



import { BookingHistory } from "./Bookings";
import Dashboard from "./Dashboard";

const titles = {
  login: "Sign in",
  register: "Create account",
  forgot: "Send reset code",
  reset: "Reset password",
};

export default function Navbar({onSaved}) {

  const dialog = useRef(null);

  const [user, setUser] = useState(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [items, setItems] = useState(null);
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");

  // Restore session

  useEffect(() => {

    const controller = new AbortController();

    const { signal } = controller;

    api.get("/auth/me", { signal })

      .then((res) => {
        if (!signal.aborted) {
          setUser(res.data.user);
        }
      })

      .catch(() => {
        // Guest session
      })

      .finally(() => {
        if (!signal.aborted) {
          setBusy(false);
        }
      });

    return () => controller.abort();

  }, []);

  // Change form

  function change(next, note = "") {
    setMode(next);
    setMessage(note);
  }

  // Clear user session

  function clearSession() {
    setUser(null);
    setItems(null);
    setEmail("");
    change("login");
  }

  // Common request handler

  async function run(action) {

    if (busy) return;

    setBusy(true);
    setMessage("");

    try {

      await action();

    } catch (err) {

      if (
        user &&
        err.response?.status === 401
      ) {
        clearSession();
      }

      setMessage(
        err.response?.data?.message ||
          "Request failed. Please try again."
      );

    } finally {

      setBusy(false);
    }
  }

  // Open account

  function open() {

    change("login");
    setItems(null);

    dialog.current.showModal();

    if (user) {

      run(async () => {

        const { data } = await api.get(
          "/bookings"
        );

        if (!Array.isArray(data.bookings)) {
          throw new Error();
        }

        setItems(data.bookings);
      });

    }
  }

  // Handle authentication forms

  function submit(e) {

    e.preventDefault();

    const body = Object.fromEntries(
      new FormData(e.currentTarget)
    );

    body.email = body.email.trim();

    setEmail(body.email);

    run(async () => {

      // Forgot password

      if (mode === "forgot") {

        const { data } = await api.post(
          "/recovery/forgot",
          body
        );

        return change(
          "reset",
          data.message
        );
      }

      // Reset password

      if (mode === "reset") {

        if (body.password !== body.confirm) {

          return setMessage(
            "Passwords do not match."
          );
        }

        await api.post("/recovery/reset", {

          email: body.email,
          code: body.code.trim(),
          password: body.password,

        });

        return change(
          "login",
          "Password updated. Sign in again."
        );
      }

      // Registration

      if (mode === "register") {

        await api.post("/auth/register", {
          ...body,
          name: body.name.trim(),
        });

        return change(
          "login",
          "Account created. Please sign in."
        );
      }

      // Login

      await api.post("/auth/login", body);

      const { data } = await api.get(
        "/auth/me"
      );

      if (!data.user) {
        throw new Error();
      }

      dialog.current.close();

      setUser(data.user);

    });
  }

  // Apply to become a hotel owner

  function apply() {

    const confirmed = window.confirm(
      "Apply to convert this account to a hotel owner account?"
    );

    if (!confirmed) return;

    run(async () => {

      await api.post(
        "/owner-applications",
        {}
      );

      setMessage(
        "Application sent. Sign in again after admin approval."
      );
    });
  }

  // Owner and admin dashboards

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

      <nav>
  <a className="brand" href="#">
    <Compass size={31} />
    Stay<span>Trail</span>
  </a>

  <a className="explore" href="#destinations">
    Destinations
  </a>

  <a className="explore" href="#hotels">
    Hotels
  </a>

  <button
    className="plain"
    onClick={onSaved}
    aria-label="Saved stays"
  >
    <Heart size={19} />
    <span>Saved</span>
  </button>

  <button disabled={busy} onClick={open}>
    <UserRound size={18} />

    {busy
      ? "Loading…"
      : user
        ? user.role === "customer"
          ? "My bookings"
          : "Dashboard"
        : "Sign in"}
  </button>
</nav>

      <dialog
        className="account"
        ref={dialog}
        aria-labelledby="account-title"

        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}

        onClose={(e) => {

          e.currentTarget
            .querySelector("form")
            ?.reset();

          setItems(null);

        }}
      >

        <button
          className="close"
          disabled={busy}
          aria-label="Close"
          onClick={() => dialog.current.close()}
        >
          ×
        </button>

        <h2 id="account-title">

          {user
            ? "My bookings"
            : titles[mode]}

        </h2>

        {message && (
          <p role="status">{message}</p>
        )}

        {user ? (

          <>

            <p>{user.name} · Customer</p>
            {Array.isArray(items) ? (
  <BookingHistory
    key={user.id}
    user={user}
    items={items}
    setItems={setItems}
    busy={busy}
    setBusy={setBusy}
    onExpired={clearSession}
    onApply={apply}
    onExplore={() => {
      dialog.current.close();

      document
        .querySelector(".finder input")
        ?.focus();
    }}
  />
) : busy ? (
  <p role="status">
    Loading your stays…
  </p>
) : null}

            {busy && <p>Working…</p>}

            {/* Owner application */}

            {items?.length === 0 && (

              <>

                <p>No bookings yet.</p>

                <button
                  className="switch"
                  disabled={busy}
                  onClick={apply}
                >
                  Apply to list a hotel
                </button>

              </>

            )}

            {/* Booking history */}

            {items?.length > 0 && (

              <BookingHistory
                items={items}
                setItems={setItems}
                busy={busy}
                setBusy={setBusy}
                onExpired={clearSession}
              />

            )}

            {/* Logout */}

            <button
              disabled={busy}

              onClick={() =>
                run(async () => {

                  await api.post(
                    "/auth/logout",
                    {}
                  );

                  dialog.current.close();

                  clearSession();

                })
              }
            >
              Sign out
            </button>

          </>

        ) : (

          <form
            key={mode}
            onSubmit={submit}
          >

            {/* Registration name */}

            {mode === "register" && (

              <label>
                Name

                <input
                  name="name"
                  required
                />
              </label>

            )}

            {/* Email */}

            <label>
              Email

              <input
                type="email"
                name="email"
                required
                defaultValue={email}
              />

            </label>

            {/* Reset code */}

            {mode === "reset" && (

              <label>
                Code from email

                <input
                  name="code"
                  autoComplete="one-time-code"
                  required
                />
              </label>

            )}

            {/* Password */}

            {mode !== "forgot" && (

              <label>

                {mode === "reset"
                  ? "New password"
                  : "Password"}

                <input
                  name="password"
                  type="password"
                  required

                  autoComplete={
                    mode === "login"
                      ? "current-password"
                      : "new-password"
                  }

                  minLength={
                    mode === "login" ? 1 : 15
                  }
                />

              </label>

            )}

            {/* Confirm password */}

            {mode === "reset" && (

              <label>
                Confirm password

                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </label>

            )}

            {["register", "reset"].includes(mode) && (

              <small>
                At least 15 characters, up to 72 UTF-8 bytes.
              </small>

            )}

            <button disabled={busy}>

              {busy
                ? "Please wait…"
                : titles[mode]}

            </button>

            {/* Forgot password button */}

            {mode === "login" && (

              <button
                className="switch"
                type="button"
                disabled={busy}
                onClick={() => change("forgot")}
              >
                Forgot password?
              </button>

            )}

            {/* Switch forms */}

            <button
              className="switch"
              type="button"
              disabled={busy}

              onClick={() =>
                change(
                  mode === "login"
                    ? "register"
                    : "login"
                )
              }
            >

              {mode === "login"
                ? "Create account"
                : "Back to sign in"}

            </button>

          </form>

        )}

      </dialog>

    </>
  );
} 