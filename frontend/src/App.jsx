import React, { useEffect, useRef, useState } from "react";
import {
  Routes,
  Route,
  Link,
  Navigate,
  useNavigate,
  useLocation
} from "react-router-dom";

import {
  BookOpen,
  Library,
  LogOut,
  Plus,
  Search,
  ArrowRight,
  Users,
  UserPlus,
  ShieldCheck,
  KeyRound,
  UserCheck,
  UserX,
  RefreshCw,
  Pencil,
  Trash2,
  History,
  Menu,
  X
} from "lucide-react";

import api from "./api";

const money = (n) => `₹${Number(n || 0).toFixed(2)}`;

const getError = (error, fallback = "Something went wrong.") => {
  if (error.response) {
    const status = error.response.status;
    const serverMessage = error.response.data?.message;

    if (serverMessage) return serverMessage;

    switch (status) {
      case 400:
        return "Invalid request. Please check the information you entered.";
      case 401:
        return "Your session has expired. Please log in again.";
      case 403:
        return "You do not have permission to perform this action.";
      case 404:
        return "The requested information could not be found.";
      case 409:
        return "This record already exists or conflicts with another record.";
      case 422:
        return "Some information is invalid. Please check your inputs.";
      case 429:
        return "Too many requests. Please try again later.";
      case 500:
        return "A server error occurred. Please try again later.";
      case 502:
      case 503:
      case 504:
        return "The server is temporarily unavailable. Please try again.";
      default:
        return fallback;
    }
  }

  if (error.request) {
    return "Unable to connect to the server. Check your internet connection or ensure the backend is running.";
  }

  if (error.message) return error.message;

  return fallback;
};

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const nav = useNavigate();
  const loc = useLocation();
  const toastTimer = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        if (active) setAuthLoading(false);
        return;
      }

      try {
        const response = await api.get("/auth/me");
        const currentUser = response.data.user;

        if (active) {
          setUser(currentUser);
          localStorage.setItem("user", JSON.stringify(currentUser));
        }
      } catch {
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        if (active) setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  const notify = (message) => {
    setToast(message);

    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }

    toastTimer.current = setTimeout(() => {
      setToast("");
      toastTimer.current = null;
    }, 3000);
  };

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  // Close mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [loc.pathname]);

  // Close mobile menu when clicking outside or pressing Escape.
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setMenuOpen(false);
    notify("Logged out successfully");
    nav("/");
  };

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const { token, user: loggedInUser } = response.data;

    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(loggedInUser));

    setUser(loggedInUser);
    nav("/");
    notify("Welcome back!");
  };

  const register = async (form) => {
    const response = await api.post("/auth/register", form);
    const { token, user: registeredUser } = response.data;

    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(registeredUser));

    setUser(registeredUser);
    nav("/");
    notify("Account created successfully");
  };

  const staff = ["admin", "librarian"].includes(user?.role);

  const navItems = [
    { label: "Explore", path: "/", show: true },
    {
      label: "Librarian Management",
      path: "/librarian-management",
      show: user?.role === "admin"
    },
    {
      label: "Members",
      path: "/member-management",
      show: staff
    },
    {
      label: "Books",
      path: "/book-management",
      show: staff
    },
    {
      label: "My library",
      path: "/my-library",
      show: user?.role === "member"
    },
    {
      label: "Dashboard",
      path: "/dashboard",
      show: staff
    }
  ];

  if (authLoading) {
    return <div className="empty">Checking your session…</div>;
  }

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brandmark">
            <div className="brandmark">
    <div className="book-stack logo-book-stack">
        <div className="book b1">READ</div>
        <div className="book b2">LEARN</div>
        <div className="book b3">GROW</div>
    </div>
</div>
          </span>

          <span>
            libra<span className="branddot">.</span>
            <small>LIBRARY MANAGEMENT</small>
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav className="desktop-nav">
          {navItems.filter((item) => item.show).map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={loc.pathname === item.path ? "active" : ""}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="top-actions">
          {user ? (
            <>
              <span className="user-chip">
                <span className="avatar">
                  {user.name?.[0]?.toUpperCase()}
                </span>
                {user.name}
              </span>

              <button
                className="icon-btn desktop-logout"
                title="Log out"
                onClick={logout}
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <>
              <Link className="login-link desktop-auth-link" to="/login">
                Log in
              </Link>

              <Link
                className="btn btn-dark btn-small desktop-auth-link"
                to="/register"
              >
                Join library <ArrowRight size={15} />
              </Link>
            </>
          )}

          {/* Mobile and tablet hamburger */}
          <div className="mobile-menu-wrapper" ref={menuRef}>
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((previous) => !previous)}
            >
              {menuOpen ? <X size={23} /> : <Menu size={23} />}
            </button>

            {menuOpen && (
              <div className="mobile-nav">
                {navItems.filter((item) => item.show).map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={loc.pathname === item.path ? "active" : ""}
                  >
                    {item.label}
                  </Link>
                ))}

                {user ? (
                  <button
                    type="button"
                    className="mobile-logout"
                    onClick={logout}
                  >
                    <LogOut size={17} /> Log out
                  </button>
                ) : (
                  <>
                    <Link to="/login">Log in</Link>
                    <Link to="/register">Join library</Link>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main>
        <Routes>
          <Route
            path="/"
            element={<Catalogue user={user} notify={notify} />}
          />

          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/" replace />
              ) : (
                <Auth mode="login" onLogin={login} />
              )
            }
          />

          <Route
            path="/register"
            element={
              user ? (
                <Navigate to="/" replace />
              ) : (
                <Auth mode="register" onRegister={register} />
              )
            }
          />

          <Route
            path="/my-library"
            element={
              user?.role === "member" ? (
                <MyLibrary />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />

          <Route
            path="/dashboard"
            element={
              staff ? <Dashboard /> : <Navigate to="/" replace />
            }
          />

          <Route
            path="/book-management"
            element={
              staff ? <BookManagement /> : <Navigate to="/" replace />
            }
          />

          <Route
            path="/librarian-management"
            element={
              user?.role === "admin" ? (
                <LibrarianManagement />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />

          <Route
            path="/member-management"
            element={
              staff ? <MemberManagement /> : <Navigate to="/" replace />
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer>
        <div className="footer-brand">
          <div className="brandmark">
    <div className="book-stack logo-book-stack">
        <div className="book b1">READ</div>
        <div className="book b2">LEARN</div>
        <div className="book b3">GROW</div>
    </div>
</div>
        </div>

        <span>A better way to discover your next read.</span>
        <span>© 2026 Libra Library</span>
      </footer>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

// ==========================================
// BOOK CATALOGUE - PUBLIC EXPLORE PAGE
// ==========================================

function Catalogue({ user, notify }) {
  const [books, setBooks] = useState([]);
  const [q, setQ] = useState("");
  const [cats, setCats] = useState([]);
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const timer = setTimeout(async () => {
      setLoading(true);

      try {
        const response = await api.get("/books", {
          params: { q, category }
        });

        if (active) setBooks(response.data.items || []);
      } catch (error) {
        if (active) notify(getError(error, "Could not load books"));
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, category]);

  useEffect(() => {
    api.get("/categories")
      .then((response) => setCats(response.data || []))
      .catch(() => {});
  }, []);

  const reserve = async (id) => {
    try {
      await api.post("/reservations", { bookId: id });
      notify("Reservation added to queue");
    } catch (error) {
      notify(getError(error, "Reservation failed"));
    }
  };

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span /> YOUR CAMPUS LIBRARY, REIMAGINED
          </div>

          <h1>
            Find your next
            <br />
            <em>great read.</em>
          </h1>

          <p>
            Explore the collection, discover new ideas, and keep your
            learning moving forward.
          </p>

          <div className="hero-stats">
            <div>
              <b>Discover</b>
              <small>Thousands of ideas</small>
            </div>
            <div>
              <b>Reserve</b>
              <small>Books from anywhere</small>
            </div>
            <div>
              <b>Read more</b>
              <small>Every single day</small>
            </div>
          </div>
        </div>

        <div className="hero-art">
          <div className="sun"></div>

          <div className="book-stack">
            <div className="book b1">
              THE
              <br />
              CREATIVE
              <br />
              MIND
            </div>
            <div className="book b2">
              DESIGN
              <br />
              YOUR
              <br />
              FUTURE
            </div>
            <div className="book b3">
              THE
              <br />
              ART OF
              <br />
              LEARNING
            </div>
          </div>

          <div className="art-note">
            A world of knowledge
            <br />
            at your fingertips.
          </div>
        </div>
      </section>

      <section className="catalog section">
        <div className="section-head">
          <div>
            <div className="eyebrow">THE COLLECTION</div>
            <h2>
              Explore the library<span className="branddot">.</span>
            </h2>
            <p>
              Find the right book for wherever your curiosity takes you.
            </p>
          </div>
        </div>

        <div className="filters">
          <label className="searchbox">
            <Search size={18} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by title, author or ISBN..."
            />
          </label>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {cats.map((c) => (
              <option value={c._id} key={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="empty">Loading the collection…</div>
        ) : books.length === 0 ? (
          <div className="empty">
            No books found. Try another search.
          </div>
        ) : (
          <div className="book-grid">
            {books.map((b, i) => (
              <article className="book-card" key={b._id}>
                <div className={`cover cover-${i % 5}`}>
                  {b.coverImage ? (
                    <img src={b.coverImage} alt={b.title} />
                  ) : (
                    <>
                      <span className="cover-kicker">
                        {b.category?.name || "THE LIBRARY COLLECTION"}
                      </span>
                      <strong>{b.title}</strong>
                      <span className="cover-author">{b.author}</span>
                      <BookOpen size={24} />
                    </>
                  )}
                </div>

                <div className="book-info">
                  <div className="book-category">
                    {b.category?.name || "GENERAL"}
                  </div>
                  <h3>{b.title}</h3>
                  <p>{b.author}</p>

                  <div className="book-bottom">
                    <span
                      className={
                        b.availableCopies > 0
                          ? "available"
                          : "unavailable"
                      }
                    >
                      <i />
                      {b.availableCopies > 0
                        ? `${b.availableCopies} available`
                        : "Currently issued"}
                    </span>

                    {b.availableCopies === 0 &&
                      user?.role === "member" && (
                        <button
                          className="text-btn"
                          onClick={() => reserve(b._id)}
                        >
                          Reserve
                        </button>
                      )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

// ==========================================
// LOGIN AND REGISTER
// ==========================================

function Auth({ mode, onLogin, onRegister }) {
  const isLogin = mode === "login";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    const form = Object.fromEntries(new FormData(e.target));

    try {
      if (isLogin) {
        await onLogin(form.email, form.password);
      } else {
        await onRegister(form);
      }
    } catch (error) {
      setError(getError(error, "Something went wrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-icon">
          <BookOpen />
        </div>

        <div className="eyebrow">
          {isLogin ? "WELCOME BACK" : "GET STARTED"}
        </div>

        <h2>{isLogin ? "Sign in to Libra" : "Join the library"}</h2>

        <p>
          {isLogin
            ? "Pick up where your curiosity left off."
            : "Create your member account and start exploring."}
        </p>

        {!isLogin && (
          <>
            <input name="name" placeholder="Full name" required />
            <input
              name="memberId"
              placeholder="Student / faculty ID"
              required
            />
            <input name="phone" placeholder="Phone (optional)" />
          </>
        )}

        <input
          name="email"
          type="email"
          placeholder="Email address"
          required
        />

        <input
          name="password"
          type="password"
          placeholder="Password (min. 8 digits)"
          minLength="8"
          required
        />

        {error && <div className="error">{error}</div>}

        <button className="btn btn-dark full" disabled={busy}>
          {busy
            ? "Please wait…"
            : isLogin
              ? "Sign in"
              : "Create account"}
          <ArrowRight size={16} />
        </button>

        <div className="auth-switch">
          {isLogin ? (
            <>
              New to the library?{" "}
              <Link to="/register">Create an account</Link>
            </>
          ) : (
            <>
              Already a member? <Link to="/login">Sign in</Link>
            </>
          )}
        </div>
      </form>
    </div>
  );
}

// ==========================================
// MY LIBRARY
// ==========================================

function MyLibrary() {
  const [loans, setLoans] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [tab, setTab] = useState("loans");
  const [err, setErr] = useState("");

  const load = async () => {
    try {
      const [a, b] = await Promise.all([
        api.get("/transactions/my"),
        api.get("/reservations/my")
      ]);

      setLoans(a.data);
      setReservations(b.data);
      setErr("");
    } catch (error) {
      setErr(getError(error, "Unable to load account"));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const renew = async (id) => {
    try {
      await api.put(`/transactions/${id}/renew`);
      await load();
    } catch (error) {
      setErr(getError(error, "Renewal failed"));
    }
  };

  const cancel = async (id) => {
    try {
      await api.delete(`/reservations/${id}`);
      await load();
    } catch (error) {
      setErr(getError(error, "Cancellation failed"));
    }
  };

  return (
    <section className="section account">
      <div className="eyebrow">YOUR READING SPACE</div>
      <h2>
        My library<span className="branddot">.</span>
      </h2>

      <div className="tabs">
        <button
          className={tab === "loans" ? "selected" : ""}
          onClick={() => setTab("loans")}
        >
          Borrowing history
        </button>
        <button
          className={tab === "reservations" ? "selected" : ""}
          onClick={() => setTab("reservations")}
        >
          Reservations
        </button>
      </div>

      {err && <p className="error">{err}</p>}

      {tab === "loans" ? (
        loans.length === 0 ? (
          <div className="empty">
            You have no borrowing history yet.
          </div>
        ) : (
          loans.map((x) => (
            <div className="record" key={x._id}>
              <div>
                <b>{x.book?.title || "Book"}</b>
                <small>
                  Issued {new Date(x.issueDate).toLocaleDateString()}
                  {" · "}
                  Due {new Date(x.dueDate).toLocaleDateString()}
                </small>
              </div>
              <span className="pill">{x.status}</span>
              {x.status === "issued" && (
                <button
                  className="text-btn"
                  onClick={() => renew(x._id)}
                >
                  Renew
                </button>
              )}
              {x.fineAmount > 0 && (
                <span>
                  Fine {money(x.fineAmount)}
                  {" "}
                  {x.finePaid ? "· Paid" : "· Unpaid"}
                </span>
              )}
            </div>
          ))
        )
      ) : reservations.length === 0 ? (
        <div className="empty">
          You have no reservations yet.
        </div>
      ) : (
        reservations.map((x) => (
          <div className="record" key={x._id}>
            <div>
              <b>{x.book?.title || "Book"}</b>
              <small>
                Reserved {new Date(x.reservedAt).toLocaleDateString()}
              </small>
            </div>
            <span className="pill">{x.status}</span>
            {["pending", "available"].includes(x.status) && (
              <button
                className="text-btn"
                onClick={() => cancel(x._id)}
              >
                Cancel
              </button>
            )}
          </div>
        ))
      )}
    </section>
  );
}

// ==========================================
// ADMIN / LIBRARIAN DASHBOARD
// ==========================================

function Dashboard() {
  const [data, setData] = useState(null);
  const [tx, setTx] = useState([]);
  const [members, setMembers] = useState([]);
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);

  const [bookId, setBookId] = useState("");
  const [memberId, setMemberId] = useState("");

  const [bookSearch, setBookSearch] = useState("");
  const [showBookDropdown, setShowBookDropdown] = useState(false);

  const [memberSearch, setMemberSearch] = useState("");
  const [showMemberDropdown, setShowMemberDropdown] = useState(false);

  const bookSelectRef = useRef(null);
  const memberSelectRef = useRef(null);

  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");

  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");
  const [issuing, setIssuing] = useState(false);

  const [exporting, setExporting] = useState("");

  const getTodayDate = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const [dueDate, setDueDate] = useState("");

  const load = async () => {
    try {
      setErr("");

      const [d, t, b, m, c] = await Promise.all([
        api.get("/reports/dashboard"),
        api.get("/transactions"),
        api.get("/books"),
        api.get("/users", { params: { role: "member" } }),
        api.get("/categories")
      ]);

      setData(d.data);
      setTx(Array.isArray(t.data) ? t.data : t.data.items || []);
      setBooks(b.data.items || []);
      setMembers(
        Array.isArray(m.data)
          ? m.data
          : m.data.items || m.data.users || []
      );
      setCategories(Array.isArray(c.data) ? c.data : []);
    } catch (error) {
      setErr(getError(error, "Dashboard could not load"));
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        bookSelectRef.current &&
        !bookSelectRef.current.contains(event.target)
      ) {
        setShowBookDropdown(false);
      }

      if (
        memberSelectRef.current &&
        !memberSelectRef.current.contains(event.target)
      ) {
        setShowMemberDropdown(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setShowBookDropdown(false);
        setShowMemberDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const filteredMembers = members.filter((member) => {
    if (member.role !== "member" || member.isActive === false) {
      return false;
    }

    const search = memberSearch.trim().toLowerCase();
    if (!search) return true;

    return (
      member.name?.toLowerCase().includes(search) ||
      member.memberId?.toLowerCase().includes(search) ||
      member.email?.toLowerCase().includes(search)
    );
  });

  const filteredBooks = books.filter((book) => {
    if (Number(book.availableCopies) <= 0) return false;

    const search = bookSearch.trim().toLowerCase();
    if (!search) return true;

    return (
      book.title?.toLowerCase().includes(search) ||
      book.author?.toLowerCase().includes(search) ||
      book.isbn?.toLowerCase().includes(search)
    );
  });

  const selectBook = (book) => {
    setBookId(book._id);
    setBookSearch(book.title);
    setShowBookDropdown(false);
  };

  const selectMember = (member) => {
    setMemberId(member._id);
    setMemberSearch(
      `${member.name} (${member.memberId || member.email})`
    );
    setShowMemberDropdown(false);
  };

  const addCategory = async (e) => {
    e.preventDefault();
    setErr("");
    setSuccess("");

    const name = categoryName.trim();

    if (!name) {
      setErr("Please enter a category name");
      return;
    }

    try {
      await api.post("/categories", {
        name,
        description: categoryDescription.trim()
      });

      setCategoryName("");
      setCategoryDescription("");
      setSuccess("Category added successfully!");
      await load();
    } catch (error) {
      setErr(getError(error, "Could not add category"));
    }
  };

  const issue = async (e) => {
    e.preventDefault();
    setErr("");
    setSuccess("");

    if (!bookId || !memberId) {
      setErr("Please select both a book and a member");
      return;
    }

    if (!dueDate) {
      setErr("Please select a due date");
      return;
    }

    const selectedDate = new Date(`${dueDate}T00:00:00`);
    const today = new Date(`${getTodayDate()}T00:00:00`);

    if (selectedDate <= today) {
      setErr("Due date must be after today");
      return;
    }

    setIssuing(true);

    try {
      await api.post("/transactions/issue", {
        bookId,
        memberId,
        dueDate
      });

      setBookId("");
      setMemberId("");
      setBookSearch("");
      setMemberSearch("");
      setDueDate("");
      setShowBookDropdown(false);
      setShowMemberDropdown(false);
      setSuccess("Book issued successfully!");

      await load();
    } catch (error) {
      setErr(getError(error, "Issue failed"));
    } finally {
      setIssuing(false);
    }
  };

  const act = async (id, action) => {
    setErr("");
    setSuccess("");

    try {
      await api.put(`/transactions/${id}/${action}`);
      setSuccess("Transaction updated successfully");
      await load();
    } catch (error) {
      setErr(getError(error, "Action failed"));
    }
  };
  const exportReport = async (type) => {
  setExporting(type);

  try {
    const response = await api.get(`/reports/export/${type}`, {
      responseType: "blob"
    });

    const blob = new Blob([response.data], {
      type: "text/csv;charset=utf-8;"
    });

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `library-${type}-report.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(url);

    setSuccess(`${type} report exported successfully.`);
    setErr("");
  } catch (error) {
    setErr(getError(error, "Could not export report."));
  } finally {
    setExporting("");
  }
};
  return (
    <section className="section dashboard">
      <div className="eyebrow">LIBRARY OVERVIEW</div>
      <h2>
        Good work starts here<span className="branddot">.</span>
      </h2>

      {err && <p className="error">{err}</p>}
      {success && <p className="success">{success}</p>}

      <div className="panel report-export-panel">
  <div className="section-head">
    <div>
      <h3>Export library reports</h3>
      <p>
        Download complete library records for analysis,
        auditing and record keeping.
      </p>
    </div>
  </div>

  <div className="report-export-grid">
    {[
      ["books", "Books inventory", "Complete book catalogue"],
      ["members", "Members", "Member accounts and status"],
      ["transactions", "Transactions", "All borrowing records"],
      ["fines", "Fine records", "Paid and outstanding fines"]
    ].map(([type, title, description]) => (
      <div className="report-export-card" key={type}>
        <div>
          <strong>{title}</strong>
          <small>{description}</small>
        </div>

        <button
          type="button"
          className="btn btn-dark"
          onClick={() => exportReport(type)}
          disabled={Boolean(exporting)}
        >
          {exporting === type ? "Exporting..." : "Export CSV"}
        </button>
      </div>
    ))}
  </div>
</div>

      {data && (
        <div className="stats-grid">
          {[
            ["Total copies", data.totalCopies],
            ["Available", data.availableCopies],
            ["Active loans", data.issued],
            ["Overdue", data.overdue],
            ["Members", data.members],
            ["Fines collected", money(data.finesCollected)]
          ].map(([key, value]) => (
            <div className="stat-card" key={key}>
              <small>{key}</small>
              <strong>{value ?? 0}</strong>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <h3>
          <Library size={19} /> Manage Categories
        </h3>

        <form className="add-form" onSubmit={addCategory}>
          <input
            type="text"
            placeholder="Category name"
            value={categoryName}
            onChange={(e) => setCategoryName(e.target.value)}
            required
          />
          <input
            type="text"
            placeholder="Category description (optional)"
            value={categoryDescription}
            onChange={(e) => setCategoryDescription(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-dark"
            disabled={!categoryName.trim()}
          >
            <Plus size={17} /> Add Category
          </button>
        </form>

        <h3>Existing Categories ({categories.length})</h3>

        {categories.length === 0 ? (
          <p className="empty">No categories added yet.</p>
        ) : (
          categories.map((category) => (
            <div className="record" key={category._id}>
              <div>
                <b>{category.name}</b>
                <small>{category.description || "No description"}</small>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="panel">
        <h3>Issue a book</h3>

        <form className="issue-form" onSubmit={issue}>
          <div className="book-select" ref={bookSelectRef}>
            <input
              type="text"
              value={bookSearch}
              placeholder="Search book by title, author or ISBN..."
              autoComplete="off"
              onFocus={() => setShowBookDropdown(true)}
              onChange={(e) => {
                setBookSearch(e.target.value);
                setBookId("");
                setShowBookDropdown(true);
              }}
              required={!bookId}
            />

            {showBookDropdown && (
              <div className="book-dropdown">
                {filteredBooks.length === 0 ? (
                  <div className="book-empty">No available books found.</div>
                ) : (
                  filteredBooks.map((book) => (
                    <button
                      type="button"
                      className="book-option"
                      key={book._id}
                      onClick={() => selectBook(book)}
                    >
                      <span className="book-option-icon">
                        <BookOpen size={19} />
                      </span>
                      <span className="book-option-details">
                        <strong>{book.title}</strong>
                        <small>Author: {book.author}</small>
                        <small>
                          ISBN: {book.isbn || "Not available"}
                        </small>
                      </span>
                      <span className="book-stock">
                        {book.availableCopies} available
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {bookId && (
              <small className="selected-book">
                ✓ Book selected successfully
              </small>
            )}
          </div>

          <div className="member-select" ref={memberSelectRef}>
            <input
              type="text"
              value={memberSearch}
              placeholder="Search member by name, ID or email..."
              autoComplete="off"
              onFocus={() => setShowMemberDropdown(true)}
              onChange={(e) => {
                setMemberSearch(e.target.value);
                setMemberId("");
                setShowMemberDropdown(true);
              }}
              required={!memberId}
            />

            {showMemberDropdown && (
              <div className="member-dropdown">
                {filteredMembers.length === 0 ? (
                  <div className="member-empty">
                    No matching members found.
                  </div>
                ) : (
                  filteredMembers.map((member) => (
                    <button
                      type="button"
                      className="member-option"
                      key={member._id}
                      onClick={() => selectMember(member)}
                    >
                      <span className="member-avatar">
                        {member.name?.[0]?.toUpperCase() || "M"}
                      </span>
                      <span className="member-details">
                        <strong>{member.name}</strong>
                        <small>
                          Member ID: {member.memberId || "Not assigned"}
                        </small>
                        <small>{member.email}</small>
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {memberId && (
              <small className="selected-member">
                ✓ Member selected successfully
              </small>
            )}
          </div>

          <div className="due-date-select">
            <label htmlFor="issueDueDate">Due Date</label>
            <input
              id="issueDueDate"
              type="date"
              value={dueDate}
              min={getTodayDate()}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
            <small>
              Select the date by which the member must return the book.
            </small>
          </div>

          <button
            type="submit"
            className="btn btn-dark"
            disabled={!bookId || !memberId || !dueDate || issuing}
          >
            {issuing ? "Issuing..." : "Issue book"}
          </button>
        </form>
      </div>

      <div className="panel">
        <h3>Recent transactions</h3>

        {tx.length === 0 ? (
          <p className="empty">No transactions available.</p>
        ) : (
          tx.slice(0, 12).map((x) => (
            <div className="record" key={x._id}>
              <div>
                <b>{x.book?.title || "Book"}</b>
                <small>
                  {x.member?.name || "Member"}
                  {" · "}
                  Due {new Date(x.dueDate).toLocaleDateString()}
                </small>
              </div>
              <span className="pill">{x.status}</span>

              {x.status !== "returned" && (
                <button
                  className="text-btn"
                  onClick={() => act(x._id, "return")}
                >
                  Mark returned
                </button>
              )}

              {x.fineAmount > 0 && !x.finePaid && (
                <button
                  className="text-btn"
                  onClick={() => act(x._id, "pay-fine")}
                >
                  Mark fine paid
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

// ==========================================
// BOOK MANAGEMENT - ADMIN / LIBRARIAN
// ==========================================

function BookManagement() {
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");

  const emptyForm = {
    title: "",
    author: "",
    isbn: "",
    category: "",
    publisher: "",
    publishedYear: "",
    totalCopies: "1",
    coverImage: "",
    shelfLocation: ""
  };

  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    api.get("/categories")
      .then((response) => {
        setCategories(
          Array.isArray(response.data) ? response.data : []
        );
      })
      .catch((err) => {
        setError(getError(err, "Could not load categories"));
      });
  }, []);

  const loadBooks = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/books", {
        params: { q: search, category, page, limit: 12 }
      });

      const result = response.data;
      setBooks(result.items || []);
      setTotalPages(Math.max(1, Number(result.totalPages || 1)));
    } catch (err) {
      setError(getError(err, "Could not load books"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => loadBooks(), 300);
    return () => clearTimeout(timer);
  }, [search, category, page]);

  const updateForm = (e) => {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const openAddForm = () => {
    setEditingId("");
    setForm(emptyForm);
    setShowForm(true);
    setError("");
    setSuccess("");
  };

  const openEditForm = (book) => {
    setEditingId(book._id);
    setForm({
      title: book.title || "",
      author: book.author || "",
      isbn: book.isbn || "",
      category: book.category?._id || book.category || "",
      publisher: book.publisher || "",
      publishedYear: book.publishedYear ?? "",
      totalCopies: String(book.totalCopies ?? 1),
      coverImage: book.coverImage || "",
      shelfLocation: book.shelfLocation || ""
    });
    setShowForm(true);
    setError("");
    setSuccess("");
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId("");
    setForm(emptyForm);
  };

  const saveBook = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);

    const payload = {
      title: form.title.trim(),
      author: form.author.trim(),
      isbn: form.isbn.trim(),
      category: form.category || null,
      publisher: form.publisher.trim(),
      publishedYear: form.publishedYear
        ? Number(form.publishedYear)
        : undefined,
      totalCopies: Number(form.totalCopies),
      coverImage: form.coverImage.trim(),
      shelfLocation: form.shelfLocation.trim()
    };

    if (!payload.title || !payload.author || !payload.isbn) {
      setError("Title, author and ISBN are required.");
      setSubmitting(false);
      return;
    }

    if (
      !Number.isInteger(payload.totalCopies) ||
      payload.totalCopies < 1
    ) {
      setError("Total copies must be a positive whole number.");
      setSubmitting(false);
      return;
    }

    if (
      payload.publishedYear !== undefined &&
      (!Number.isInteger(payload.publishedYear) ||
        payload.publishedYear < 0)
    ) {
      setError("Enter a valid publication year.");
      setSubmitting(false);
      return;
    }

    try {
      if (editingId) {
        await api.put(`/books/${editingId}`, payload);
        setSuccess("Book updated successfully.");
      } else {
        await api.post("/books", payload);
        setSuccess("Book added successfully.");
      }

      closeForm();
      await loadBooks();
    } catch (err) {
      setError(getError(err, "Could not save book."));
    } finally {
      setSubmitting(false);
    }
  };

  const deleteBook = async (book) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${book.title}"?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await api.delete(`/books/${book._id}`);
      setSuccess("Book deleted successfully.");

      if (books.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        await loadBooks();
      }
    } catch (err) {
      setError(getError(err, "Could not delete book."));
    }
  };

  return (
    <section className="section dashboard">
      <div className="eyebrow">LIBRARY INVENTORY</div>
      <h2>
        Book management<span className="branddot">.</span>
      </h2>
      <p>
        Add, update, search and manage books in your library collection.
      </p>

      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}

      <div className="stats-grid">
        <div className="stat-card">
          <small>Books on this page</small>
          <strong>{books.length}</strong>
        </div>
        <div className="stat-card">
          <small>Available copies on this page</small>
          <strong>
            {books.reduce(
              (total, book) =>
                total + Number(book.availableCopies || 0),
              0
            )}
          </strong>
        </div>
        <div className="stat-card">
          <small>Page</small>
          <strong>{page} / {totalPages}</strong>
        </div>
      </div>

      <div className="panel">
        <div className="section-head">
          <div>
            <h3>
              <BookOpen size={19} /> Library collection
            </h3>
            <p>Search and manage your book inventory.</p>
          </div>
          <button
            type="button"
            className="btn btn-dark"
            onClick={openAddForm}
          >
            <Plus size={17} /> Add new book
          </button>
        </div>

        <div className="filters">
          <label className="searchbox">
            <Search size={18} />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, author or ISBN..."
            />
          </label>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showForm && (
        <div className="panel">
          <div className="section-head">
            <h3>{editingId ? "Edit book details" : "Add a new book"}</h3>
            <button type="button" className="btn" onClick={closeForm}>
              Close
            </button>
          </div>

          <form className="add-form" onSubmit={saveBook}>
            <input name="title" value={form.title} onChange={updateForm} placeholder="Book title" required />
            <input name="author" value={form.author} onChange={updateForm} placeholder="Author" required />
            <input name="isbn" value={form.isbn} onChange={updateForm} placeholder="ISBN" required />

            <select name="category" value={form.category} onChange={updateForm}>
              <option value="">Select category (optional)</option>
              {categories.map((item) => (
                <option key={item._id} value={item._id}>{item.name}</option>
              ))}
            </select>

            <input name="publisher" value={form.publisher} onChange={updateForm} placeholder="Publisher" />
            <input name="publishedYear" type="number" min="0" value={form.publishedYear} onChange={updateForm} placeholder="Publication year" />
            <input name="totalCopies" type="number" min="1" value={form.totalCopies} onChange={updateForm} placeholder="Total copies" required />
            <input name="shelfLocation" value={form.shelfLocation} onChange={updateForm} placeholder="Shelf location" />
            <input name="coverImage" type="url" value={form.coverImage} onChange={updateForm} placeholder="Cover image URL (optional)" />

            <button type="submit" className="btn btn-dark" disabled={submitting}>
              {submitting ? "Saving..." : editingId ? "Save changes" : "Add book"}
            </button>
            <button type="button" className="btn" onClick={closeForm} disabled={submitting}>
              Cancel
            </button>
          </form>
        </div>
      )}

      <div className="panel">
        {loading ? (
          <div className="empty">Loading books...</div>
        ) : books.length === 0 ? (
          <div className="empty">
            No books found. Try another search or add a new book.
          </div>
        ) : (
          books.map((book) => (
            <div className="record" key={book._id}>
              <div>
                <b>{book.title}</b>
                <small>Author: {book.author}</small>
                <small>ISBN: {book.isbn}</small>
                <small>Category: {book.category?.name || "General"}</small>
                <small>
                  Copies: {book.availableCopies} available / {book.totalCopies} total
                </small>
                {book.shelfLocation && <small>Shelf: {book.shelfLocation}</small>}
              </div>

              <button type="button" className="text-btn" onClick={() => openEditForm(book)}>
                <Pencil size={15} /> Edit
              </button>
              <button type="button" className="text-btn" onClick={() => deleteBook(book)}>
                <Trash2 size={15} /> Delete
              </button>
            </div>
          ))
        )}

        <div className="section-head">
          <button
            type="button"
            className="btn"
            disabled={page <= 1 || loading}
            onClick={() => setPage((previous) => previous - 1)}
          >
            Previous
          </button>
          <span>Page {page} of {totalPages}</span>
          <button
            type="button"
            className="btn"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((previous) => previous + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}

// ==========================================
// LIBRARIAN MANAGEMENT - ADMIN ONLY
// ==========================================

function LibrarianManagement() {
  const [librarians, setLibrarians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: ""
  });

  const [passwordId, setPasswordId] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const loadLibrarians = async () => {
    setLoading(true);
    setErr("");

    try {
      const response = await api.get("/users", {
        params: { role: "librarian", page: 1 }
      });
      setLibrarians(response.data.items || []);
    } catch (error) {
      setErr(getError(error, "Could not load librarian accounts"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLibrarians();
  }, []);

  const updateForm = (e) => {
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value
    }));
  };

  const createLibrarian = async (e) => {
    e.preventDefault();
    setErr("");
    setSuccess("");
    setSubmitting(true);

    try {
      await api.post("/users/librarians", {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        phone: form.phone.trim()
      });

      setForm({ name: "", email: "", password: "", phone: "" });
      setShowCreate(false);
      setSuccess("Librarian account created successfully!");
      await loadLibrarians();
    } catch (error) {
      setErr(getError(error, "Could not create librarian account"));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (librarian) => {
    setErr("");
    setSuccess("");
    const newStatus = !librarian.isActive;

    if (!window.confirm(
      `Are you sure you want to ${
        newStatus ? "activate" : "deactivate"
      } ${librarian.name}'s account?`
    )) return;

    try {
      await api.put(`/users/${librarian._id}/status`, {
        isActive: newStatus
      });

      setSuccess(
        `Librarian account ${newStatus ? "activated" : "deactivated"} successfully`
      );
      await loadLibrarians();
    } catch (error) {
      setErr(getError(error, "Could not update librarian status"));
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();

    if (!passwordId || newPassword.length < 6) {
      setErr("Password must contain at least 6 characters");
      return;
    }

    setErr("");
    setSuccess("");

    try {
      await api.put(`/users/${passwordId}/password`, {
        password: newPassword
      });
      setPasswordId("");
      setNewPassword("");
      setSuccess("Librarian password updated successfully");
    } catch (error) {
      setErr(getError(error, "Could not update password"));
    }
  };

  return (
    <section className="section dashboard">
      <div className="eyebrow">ADMINISTRATION</div>
      <h2>
        Librarian management<span className="branddot">.</span>
      </h2>
      <p>Manage librarian accounts and access to the library system.</p>

      {err && <p className="error">{err}</p>}
      {success && <p className="success">{success}</p>}

      <div className="stats-grid">
        <div className="stat-card">
          <small>Total librarians</small>
          <strong>{librarians.length}</strong>
        </div>
        <div className="stat-card">
          <small>Active accounts</small>
          <strong>{librarians.filter((u) => u.isActive).length}</strong>
        </div>
        <div className="stat-card">
          <small>Inactive accounts</small>
          <strong>{librarians.filter((u) => !u.isActive).length}</strong>
        </div>
      </div>

      <div className="panel">
        <div className="section-head">
          <div>
            <h3><UserPlus size={19} /> Create librarian account</h3>
            <p>Add a new librarian who can manage books and transactions.</p>
          </div>
          <button
            type="button"
            className="btn btn-dark"
            onClick={() => setShowCreate(!showCreate)}
          >
            <Plus size={17} />
            {showCreate ? "Close form" : "Add librarian"}
          </button>
        </div>

        {showCreate && (
          <form className="add-form" onSubmit={createLibrarian}>
            <input name="name" value={form.name} onChange={updateForm} placeholder="Full name" required />
            <input name="email" type="email" value={form.email} onChange={updateForm} placeholder="Email address" required />
            <input name="password" type="password" value={form.password} onChange={updateForm} placeholder="Temporary password (min. 8 digits)" minLength="8" required />
            <input name="phone" value={form.phone} onChange={updateForm} placeholder="Phone number (optional)" />
            <button type="submit" className="btn btn-dark" disabled={submitting}>
              {submitting ? "Creating..." : "Create account"}
            </button>
          </form>
        )}
      </div>

      <div className="panel">
        <div className="section-head">
          <div>
            <h3><Users size={19} /> Librarian accounts</h3>
            <p>View and manage existing librarian accounts.</p>
          </div>
          <button type="button" className="btn btn-dark" onClick={loadLibrarians} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="empty">Loading librarian accounts…</div>
        ) : librarians.length === 0 ? (
          <div className="empty">No librarian accounts found.</div>
        ) : (
          librarians.map((librarian) => (
            <div className="record" key={librarian._id}>
              <div>
                <b>{librarian.name}</b>
                <small>{librarian.email}</small>
                {librarian.phone && <small>Phone: {librarian.phone}</small>}
                <small>
                  Created:{" "}
                  {librarian.createdAt
                    ? new Date(librarian.createdAt).toLocaleDateString()
                    : "Not available"}
                </small>
              </div>

              <span className="pill">
                {librarian.isActive ? "Active" : "Inactive"}
              </span>

              <button type="button" className="text-btn" onClick={() => toggleStatus(librarian)}>
                {librarian.isActive ? (
                  <><UserX size={15} /> Deactivate</>
                ) : (
                  <><UserCheck size={15} /> Activate</>
                )}
              </button>

              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setPasswordId(librarian._id);
                  setNewPassword("");
                  setErr("");
                }}
              >
                <KeyRound size={15} /> Reset password
              </button>
            </div>
          ))
        )}
      </div>

      {passwordId && (
        <div className="panel">
          <h3><ShieldCheck size={19} /> Reset librarian password</h3>
          <form className="add-form" onSubmit={resetPassword}>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              minLength="6"
              required
            />
            <button type="submit" className="btn btn-dark" disabled={newPassword.length < 6}>
              Update password
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setPasswordId("");
                setNewPassword("");
              }}
            >
              Cancel
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
// ==========================================
// MEMBER MANAGEMENT - ADMIN / LIBRARIAN
// ==========================================

function MemberManagement() {
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    memberId: "",
    phone: "",
    password: ""
  });

  const [passwordId, setPasswordId] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [historyId, setHistoryId] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadMembers = async () => {
    setLoading(true);
    setErr("");

    try {
      const response = await api.get("/users", {
        params: {
          role: "member",
          q: search,
          page: 1
        }
      });

      setMembers(response.data.items || []);
    } catch (error) {
      setErr(getError(error, "Could not load members"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMembers();
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  const updateForm = (e) => {
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value
    }));
  };

  const resetForm = () => {
    setForm({
      name: "",
      email: "",
      memberId: "",
      phone: "",
      password: ""
    });

    setEditingId("");
    setShowForm(false);
  };

  const startEdit = (member) => {
    setEditingId(member._id);

    setForm({
      name: member.name || "",
      email: member.email || "",
      memberId: member.memberId || "",
      phone: member.phone || "",
      password: ""
    });

    setShowForm(true);
    setErr("");
    setSuccess("");
  };

  const saveMember = async (e) => {
    e.preventDefault();

    setErr("");
    setSuccess("");

    try {
      if (editingId) {
        await api.put(`/users/${editingId}`, {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          memberId: form.memberId.trim(),
          phone: form.phone.trim()
        });

        setSuccess("Member details updated successfully");
      } else {
        await api.post("/users/members", {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          memberId: form.memberId.trim(),
          phone: form.phone.trim(),
          password: form.password
        });

        setSuccess("Member account created successfully");
      }

      resetForm();
      await loadMembers();
    } catch (error) {
      setErr(getError(error, "Could not save member"));
    }
  };

  const toggleStatus = async (member) => {
    const newStatus = !member.isActive;

    if (!window.confirm(
      `Are you sure you want to ${
        newStatus ? "activate" : "deactivate"
      } ${member.name}?`
    )) return;

    setErr("");
    setSuccess("");

    try {
      await api.put(`/users/${member._id}/status`, {
        isActive: newStatus
      });

      setSuccess(
        `Member ${
          newStatus ? "activated" : "deactivated"
        } successfully`
      );

      await loadMembers();
    } catch (error) {
      setErr(getError(error, "Could not update member status"));
    }
  };

  const resetMemberPassword = async (e) => {
    e.preventDefault();

    if (newPassword.length < 6) {
      setErr("Password must contain at least 6 characters");
      return;
    }

    try {
      await api.put(`/users/${passwordId}/password`, {
        password: newPassword
      });

      setPasswordId("");
      setNewPassword("");
      setSuccess("Member password reset successfully");
      setErr("");
    } catch (error) {
      setErr(getError(error, "Could not reset password"));
    }
  };

  // Load the selected member's borrowing history.
  const viewHistory = async (member) => {
    setHistoryId(member._id);
    setHistory([]);
    setHistoryLoading(true);
    setErr("");

    try {
      const response = await api.get(
        `/users/${member._id}/history`
      );

      setHistory(response.data.history || []);
    } catch (error) {
      setErr(
        getError(error, "Could not load member borrowing history")
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const closeHistory = () => {
    setHistoryId("");
    setHistory([]);
    setHistoryLoading(false);
  };

  return (
    <section className="section dashboard">
      <div className="eyebrow">LIBRARY ACCOUNTS</div>

      <h2>
        Member management<span className="branddot">.</span>
      </h2>

      <p>Register and manage library members.</p>

      {err && <p className="error">{err}</p>}
      {success && <p className="success">{success}</p>}

      <div className="stats-grid">
        <div className="stat-card">
          <small>Members loaded</small>
          <strong>{members.length}</strong>
        </div>

        <div className="stat-card">
          <small>Active members loaded</small>
          <strong>
            {members.filter((m) => m.isActive).length}
          </strong>
        </div>

        <div className="stat-card">
          <small>Inactive members loaded</small>
          <strong>
            {members.filter((m) => !m.isActive).length}
          </strong>
        </div>
      </div>

      {/* Add / Edit member form */}
      <div className="panel">
        <div className="section-head">
          <div>
            <h3>
              <UserPlus size={19} /> Add a member
            </h3>

            <p>Create a member account for the library.</p>
          </div>

          <button
            className="btn btn-dark"
            type="button"
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                setEditingId("");

                setForm({
                  name: "",
                  email: "",
                  memberId: "",
                  phone: "",
                  password: ""
                });

                setShowForm(true);
              }
            }}
          >
            <Plus size={17} />
            {showForm ? "Close form" : "Add member"}
          </button>
        </div>

        {showForm && (
          <form className="add-form" onSubmit={saveMember}>
            <input
              name="name"
              value={form.name}
              onChange={updateForm}
              placeholder="Full name"
              required
            />

            <input
              name="email"
              type="email"
              value={form.email}
              onChange={updateForm}
              placeholder="Email address"
              required
            />

            <input
              name="memberId"
              value={form.memberId}
              onChange={updateForm}
              placeholder="Member ID"
              required
            />

            <input
              name="phone"
              value={form.phone}
              onChange={updateForm}
              placeholder="Phone (optional)"
            />

            {!editingId && (
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={updateForm}
                placeholder="Temporary password (min. 8 digits)"
                minLength="8"
                required
              />
            )}

            <button type="submit" className="btn btn-dark">
              {editingId ? "Save changes" : "Create member"}
            </button>

            <button
              type="button"
              className="btn"
              onClick={resetForm}
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      {/* Members and History side-by-side */}
      <div className="member-history-layout">

        {/* LEFT: Members list */}
        <div className="members-column">
          <div className="panel">
            <div className="section-head">
              <div>
                <h3>
                  <Users size={19} /> Members
                </h3>

                <p>Search and manage member accounts.</p>
              </div>

              <button
                type="button"
                className="btn btn-dark"
                onClick={loadMembers}
                disabled={loading}
              >
                <RefreshCw size={16} /> Refresh
              </button>
            </div>

            <label className="searchbox">
              <Search size={18} />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email or member ID..."
              />
            </label>

            {loading ? (
              <div className="empty">Loading members…</div>
            ) : members.length === 0 ? (
              <div className="empty">No members found.</div>
            ) : (
              members.map((member) => (
                <div className="record member-record" key={member._id}>
                  <div>
                    <b>{member.name}</b>
                    <small>{member.email}</small>

                    <small>
                      Member ID: {member.memberId || "Not assigned"}
                    </small>

                    {member.phone && (
                      <small>Phone: {member.phone}</small>
                    )}
                  </div>

                  <span className="pill">
                    {member.isActive ? "Active" : "Inactive"}
                  </span>

                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => startEdit(member)}
                  >
                    <Pencil size={15} /> Edit
                  </button>

                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => toggleStatus(member)}
                  >
                    {member.isActive ? (
                      <>
                        <UserX size={15} /> Deactivate
                      </>
                    ) : (
                      <>
                        <UserCheck size={15} /> Activate
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => {
                      setPasswordId(member._id);
                      setNewPassword("");
                    }}
                  >
                    <KeyRound size={15} /> Reset password
                  </button>

                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => viewHistory(member)}
                  >
                    <History size={15} /> History
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* RIGHT: Selected member's borrowing history */}
        <div className="history-column">
          {historyId ? (
            <div className="panel history-panel">
              <div className="section-head">
                <h3>
                  <History size={19} /> Member borrowing history
                </h3>

                <button
                  type="button"
                  className="btn"
                  onClick={closeHistory}
                >
                  Close
                </button>
              </div>

              {historyLoading ? (
                <div className="empty">
                  Loading borrowing history…
                </div>
              ) : history.length === 0 ? (
                <div className="empty">
                  No borrowing history found for this member.
                </div>
              ) : (
                history.map((item, index) => (
                  <div
                    className="record"
                    key={item._id || index}
                  >
                    <div>
                      <b>
                        {item.book?.title ||
                          item.bookTitle ||
                          "Book"}
                      </b>

                      <small>
                        Issued:{" "}
                        {item.issueDate
                          ? new Date(item.issueDate).toLocaleDateString()
                          : "Not available"}
                      </small>

                      <small>
                        Due:{" "}
                        {item.dueDate
                          ? new Date(item.dueDate).toLocaleDateString()
                          : "Not available"}
                      </small>

                      {item.returnDate && (
                        <small>
                          Returned:{" "}
                          {new Date(item.returnDate).toLocaleDateString()}
                        </small>
                      )}
                    </div>

                    <span className="pill">
                      {item.status || "Unknown"}
                    </span>

                    {Number(item.fineAmount) > 0 && (
                      <span>
                        Fine: {money(item.fineAmount)}
                        {item.finePaid ? " · Paid" : " · Unpaid"}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="panel history-empty-panel">
              <History size={28} />
              <h3>Borrowing history</h3>
              <p>
                Select a member from the Members list to view their
                borrowing history here.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Password reset */}
      {passwordId && (
        <div className="panel">
          <h3>
            <ShieldCheck size={19} /> Reset member password
          </h3>

          <form className="add-form" onSubmit={resetMemberPassword}>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              minLength="6"
              required
            />

            <button
              type="submit"
              className="btn btn-dark"
              disabled={newPassword.length < 6}
            >
              Update password
            </button>

            <button
              type="button"
              className="btn"
              onClick={() => {
                setPasswordId("");
                setNewPassword("");
              }}
            >
              Cancel
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

export default App;