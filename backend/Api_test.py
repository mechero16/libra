
"""
Library Management System - API Acceptance Tests (50 cases)

Usage:
    python3 api_tests.py

Environment variables:
    LMS_API             (default: http://localhost:5000/api)
    LMS_ADMIN_EMAIL     (default: admin@example.com)
    LMS_ADMIN_PASSWORD (default: Admin@12345)
    LMS_DEMO_PASSWORD   (default: Demo@12345)

Requirements:
    pip install requests

Backend:
    Must be running with DEMO_PASSWORD set.
    Demo accounts must be seeded.
"""

import requests
import json
import sys
import time
import os


# =========================================================
# CONFIGURATION
# =========================================================

B = os.environ.get("LMS_API", "http://localhost:5000/api")

ADMIN_EMAIL = os.environ.get(
    "LMS_ADMIN_EMAIL",
    "admin@example.com"
)

ADMIN_PW = os.environ.get(
    "LMS_ADMIN_PASSWORD",
    "Admin@12345"
)

DEMO_PW = os.environ.get(
    "LMS_DEMO_PASSWORD",
    "Demo@12345"
)

res = []


# =========================================================
# HELPER FUNCTIONS
# =========================================================

def t(id_, name, exp, r, extra=""):
    """Record the result of an API test."""

    ok = r.status_code == exp
    msg = ""

    try:
        j = r.json()
        msg = (
            j.get("message", "")
            if isinstance(j, dict)
            else f"{len(j)} items"
        )
    except:
        msg = r.text[:60]

    res.append((
        id_,
        name,
        exp,
        r.status_code,
        "PASS" if ok else "FAIL",
        msg or extra
    ))

    return r


def login(e, p):
    """Login using email and password."""

    return requests.post(
        f"{B}/auth/login",
        json={
            "email": e,
            "password": p
        }
    )


def H(tok):
    """Generate JWT authorization headers."""

    return {
        "Authorization": "Bearer " + tok
    }


# =========================================================
# AUTHENTICATION TESTS
# =========================================================

tok = {}

accounts = {
    "admin": (ADMIN_EMAIL, ADMIN_PW),
    "lib": ("librarian@library.com", DEMO_PW),
    "mem": ("rahul@library.com", DEMO_PW),
    "mem2": ("sneha@library.com", DEMO_PW)
}

for k, (e, p) in accounts.items():
    r = login(e, p)

    print(f"\nLogin test: {k}")
    print("Status:", r.status_code)
    print("Response:", r.text)

    try:
        data = r.json()
    except ValueError:
        print("ERROR: Backend did not return valid JSON.")
        sys.exit(1)

    if r.status_code != 200 or "token" not in data:
        print(f"ERROR: Login failed for {k}.")
        print("Check the email, password and backend login response.")
        sys.exit(1)

    tok[k] = data["token"]

    if k == "admin":
        t("AUTH-01", "Login admin", 200, r)

    r = login(e, p)
    tok[k] = r.json()["token"]

    if k == "admin":
        t("AUTH-01", "Login admin", 200, r)

t(
    "AUTH-02",
    "Login wrong password",
    401,
    login(ADMIN_EMAIL, "wrong")
)

t(
    "AUTH-03",
    "Login missing fields",
    400,
    requests.post(
        f"{B}/auth/login",
        json={}
    )
)

u = f"tester{int(time.time())}"

r = t(
    "AUTH-04",
    "Register new member",
    201,
    requests.post(
        f"{B}/auth/register",
        json={
            "name": "Test User",
            "email": u + "@example.com",
            "password": "Secret123",
            "memberId": u
        }
    )
)

t(
    "AUTH-05",
    "Register duplicate email",
    409,
    requests.post(
        f"{B}/auth/register",
        json={
            "name": "Test User",
            "email": u + "@example.com",
            "password": "Secret123",
            "memberId": u + "x"
        }
    )
)

t(
    "AUTH-06",
    "Register short password",
    400,
    requests.post(
        f"{B}/auth/register",
        json={
            "name": "T",
            "email": "a@b.com",
            "password": "123",
            "memberId": "zz"
        }
    )
)

r = requests.post(
    f"{B}/auth/register",
    json={
        "name": "Hacker",
        "email": u + "h@example.com",
        "password": "Secret123",
        "memberId": u + "h",
        "role": "admin"
    }
)

role = r.json()["user"]["role"]

res.append((
    "AUTH-07",
    "Register ignores role=admin escalation",
    "member",
    role,
    "PASS" if role == "member" else "FAIL",
    "role forced to member"
))

t(
    "AUTH-08",
    "GET /auth/me with token",
    200,
    requests.get(
        f"{B}/auth/me",
        headers=H(tok["mem"])
    )
)

t(
    "AUTH-09",
    "GET /auth/me without token",
    401,
    requests.get(f"{B}/auth/me")
)

t(
    "AUTH-10",
    "GET /auth/me forged token",
    401,
    requests.get(
        f"{B}/auth/me",
        headers=H("abc.def.ghi")
    )
)


# =========================================================
# CATALOGUE AND CATEGORY TESTS
# =========================================================

t(
    "CAT-01",
    "Public book list",
    200,
    requests.get(f"{B}/books")
)

r = t(
    "CAT-02",
    "Search books q=clean",
    200,
    requests.get(
        f"{B}/books",
        params={"q": "clean"}
    )
)

t(
    "CAT-03",
    "Categories list (public)",
    200,
    requests.get(f"{B}/categories")
)


# =========================================================
# ROLE-BASED ACCESS CONTROL TESTS
# =========================================================

t(
    "RBAC-01",
    "Member cannot create book",
    403,
    requests.post(
        f"{B}/books",
        headers=H(tok["mem"]),
        json={}
    )
)

t(
    "RBAC-02",
    "Member cannot view reports",
    403,
    requests.get(
        f"{B}/reports/dashboard",
        headers=H(tok["mem"])
    )
)

t(
    "RBAC-03",
    "Member cannot list users",
    403,
    requests.get(
        f"{B}/users",
        headers=H(tok["mem"])
    )
)

t(
    "RBAC-04",
    "Librarian cannot read settings",
    403,
    requests.get(
        f"{B}/settings",
        headers=H(tok["lib"])
    )
)

t(
    "RBAC-05",
    "Librarian cannot create librarian",
    403,
    requests.post(
        f"{B}/users/librarians",
        headers=H(tok["lib"]),
        json={}
    )
)

t(
    "RBAC-06",
    "Admin reads settings",
    200,
    requests.get(
        f"{B}/settings",
        headers=H(tok["admin"])
    )
)

t(
    "RBAC-07",
    "Librarian dashboard report",
    200,
    requests.get(
        f"{B}/reports/dashboard",
        headers=H(tok["lib"])
    )
)

t(
    "RBAC-08",
    "Unauthenticated issue book",
    401,
    requests.post(
        f"{B}/transactions/issue",
        json={}
    )
)


# =========================================================
# SETTINGS TESTS
# =========================================================

t(
    "SET-01",
    "Admin updates fine/day to 5",
    200,
    requests.put(
        f"{B}/settings",
        headers=H(tok["admin"]),
        json={"finePerDay": 5}
    )
)

t(
    "SET-02",
    "Settings rejects negative fine",
    400,
    requests.put(
        f"{B}/settings",
        headers=H(tok["admin"]),
        json={"finePerDay": -1}
    )
)

t(
    "SET-03",
    "Settings rejects empty body",
    400,
    requests.put(
        f"{B}/settings",
        headers=H(tok["admin"]),
        json={}
    )
)


# =========================================================
# CATEGORY AND BOOK LIFECYCLE TESTS
# =========================================================

cn = "QA Category " + u

r = t(
    "CAT-04",
    "Librarian creates category",
    201,
    requests.post(
        f"{B}/categories",
        headers=H(tok["lib"]),
        json={
            "name": cn,
            "description": "qa"
        }
    )
)

cid = r.json()["_id"]

t(
    "CAT-05",
    "Duplicate category rejected",
    409,
    requests.post(
        f"{B}/categories",
        headers=H(tok["lib"]),
        json={
            "name": cn.lower()
        }
    )
)

bk = {
    "title": "QA Test Book",
    "author": "QA Author",
    "isbn": "QA-" + u,
    "category": cid,
    "totalCopies": 1,
    "availableCopies": 1,
    "publishedYear": 2024
}

r = t(
    "BOOK-01",
    "Librarian creates book",
    201,
    requests.post(
        f"{B}/books",
        headers=H(tok["lib"]),
        json=bk
    )
)

bid = (
    r.json().get("_id")
    or r.json().get("book", {}).get("_id")
)

t(
    "BOOK-02",
    "Duplicate ISBN rejected",
    409,
    requests.post(
        f"{B}/books",
        headers=H(tok["lib"]),
        json=bk
    )
)

t(
    "CAT-06",
    "Delete category in use blocked",
    400,
    requests.delete(
        f"{B}/categories/{cid}",
        headers=H(tok["lib"])
    )
)


# =========================================================
# MEMBER LOOKUP
# =========================================================

def mid(email):
    """Find a member ID using the member's email."""

    j = requests.get(
        f"{B}/users",
        headers=H(tok["lib"]),
        params={
            "role": "member",
            "q": email
        }
    ).json()

    return next(
        m["_id"]
        for m in j["items"]
        if m["email"] == email
    )


rahul = mid("rahul@library.com")
sneha = mid("sneha@library.com")


# =========================================================
# TRANSACTION TESTS
# =========================================================

r = t(
    "TXN-01",
    "Issue book to member",
    201,
    requests.post(
        f"{B}/transactions/issue",
        headers=H(tok["lib"]),
        json={
            "bookId": bid,
            "memberId": sneha
        }
    )
)

tx = r.json()

txid = (
    tx.get("_id")
    or tx.get("transaction", {}).get("_id")
)

# Issue when no copies are available.

r = requests.post(
    f"{B}/transactions/issue",
    headers=H(tok["lib"]),
    json={
        "bookId": bid,
        "memberId": rahul
    }
)

res.append((
    "TXN-02",
    "Issue when no copies available",
    ">=400",
    r.status_code,
    "PASS" if r.status_code >= 400 else "FAIL",
    r.json().get("message", "")
))

t(
    "TXN-03",
    "Member cannot issue books",
    403,
    requests.post(
        f"{B}/transactions/issue",
        headers=H(tok["mem"]),
        json={
            "bookId": bid,
            "memberId": rahul
        }
    )
)

t(
    "TXN-04",
    "Member views own loans",
    200,
    requests.get(
        f"{B}/transactions/my",
        headers=H(tok["mem2"])
    )
)

t(
    "TXN-05",
    "Member renews own loan",
    200,
    requests.put(
        f"{B}/transactions/{txid}/renew",
        headers=H(tok["mem2"])
    )
)

t(
    "TXN-06",
    "Second renewal blocked",
    400,
    requests.put(
        f"{B}/transactions/{txid}/renew",
        headers=H(tok["mem2"])
    )
)

t(
    "TXN-07",
    "Other member cannot renew",
    403,
    requests.put(
        f"{B}/transactions/{txid}/renew",
        headers=H(tok["mem"])
    )
)


# =========================================================
# RESERVATION TESTS
# =========================================================

r = t(
    "RES-01",
    "Member reserves unavailable book",
    201,
    requests.post(
        f"{B}/reservations",
        headers=H(tok["mem"]),
        json={"bookId": bid}
    )
)

t(
    "RES-02",
    "Duplicate reservation blocked",
    409,
    requests.post(
        f"{B}/reservations",
        headers=H(tok["mem"]),
        json={"bookId": bid}
    )
)

t(
    "RES-03",
    "Member lists reservations",
    200,
    requests.get(
        f"{B}/reservations/my",
        headers=H(tok["mem"])
    )
)


# =========================================================
# RETURN AND RESERVATION PROMOTION TESTS
# =========================================================

t(
    "TXN-08",
    "Return book",
    200,
    requests.put(
        f"{B}/transactions/{txid}/return",
        headers=H(tok["lib"])
    )
)

t(
    "TXN-09",
    "Return already-returned loan",
    404,
    requests.put(
        f"{B}/transactions/{txid}/return",
        headers=H(tok["lib"])
    )
)

rr = requests.get(
    f"{B}/reservations/my",
    headers=H(tok["mem"])
).json()

rl = (
    rr
    if isinstance(rr, list)
    else rr.get("reservations", [])
)

st = [
    x["status"]
    for x in rl
    if (
        (x.get("book") or {}).get("_id") == bid
        or x.get("book") == bid
    )
]

res.append((
    "RES-04",
    "Reservation promoted to 'available' after return",
    "available",
    st[0] if st else "?",
    "PASS" if st and st[0] == "available" else "FAIL",
    "queue promotion"
))


# =========================================================
# BOOK DELETION TESTS
# =========================================================

t(
    "BOOK-03",
    "Delete book with borrowing history blocked",
    400,
    requests.delete(
        f"{B}/books/{bid}",
        headers=H(tok["lib"])
    )
)

r = requests.post(
    f"{B}/books",
    headers=H(tok["lib"]),
    json={
        **bk,
        "isbn": "QB-" + u,
        "title": "QA Disposable Book"
    }
)

t(
    "BOOK-04",
    "Delete book without history",
    200,
    requests.delete(
        f"{B}/books/{r.json()['_id']}",
        headers=H(tok["lib"])
    )
)


# =========================================================
# REPORT TESTS
# =========================================================

t(
    "RPT-01",
    "CSV export books",
    200,
    requests.get(
        f"{B}/reports/export/books",
        headers=H(tok["lib"])
    )
)

t(
    "RPT-02",
    "Overdue report",
    200,
    requests.get(
        f"{B}/reports/overdue",
        headers=H(tok["lib"])
    )
)

t(
    "RPT-03",
    "Popular books report",
    200,
    requests.get(
        f"{B}/reports/popular-books",
        headers=H(tok["lib"])
    )
)


# =========================================================
# USER MANAGEMENT TESTS
# =========================================================

t(
    "USR-01",
    "Admin creates librarian",
    201,
    requests.post(
        f"{B}/users/librarians",
        headers=H(tok["admin"]),
        json={
            "name": "QA Lib",
            "email": u + "lib@example.com",
            "password": "Secret123"
        }
    )
)


# =========================================================
# SYSTEM TESTS
# =========================================================

t(
    "SYS-01",
    "Unknown route 404",
    404,
    requests.get(f"{B}/nope")
)

t(
    "SYS-02",
    "Malformed JSON 400",
    400,
    requests.post(
        f"{B}/auth/login",
        data="{bad",
        headers={
            "Content-Type": "application/json"
        }
    )
)


# =========================================================
# FINAL TEST SUMMARY
# =========================================================

p = sum(
    1 for x in res
    if x[4] == "PASS"
)

f = len(res) - p

json.dump(
    res,
    open("api_results.json", "w"),
    indent=1
)

print(
    f"{'ID':8} {'Test':46} {'Exp':>6} "
    f"{'Got':>6}  Result"
)

for x in res:
    print(
        f"{str(x[0]):8} "
        f"{x[1][:46]:46} "
        f"{str(x[2]):>6} "
        f"{str(x[3]):>6}  "
        f"{x[4]}  "
        f"{x[5][:50]}"
    )

print(
    f"\nTOTAL {len(res)}  "
    f"PASSED {p}  "
    f"FAILED {f}"
)

sys.exit(0 if f == 0 else 1)
