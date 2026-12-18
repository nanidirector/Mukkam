const test = require("node:test");

const assert = require("node:assert/strict");

const {
  validateEnv
} = require("../config/apiPolicy");

const base = "http://127.0.0.1:5001/api";

const origin = "http://localhost:5173";

// ========================================
// COMMON REQUEST FUNCTION
// ========================================

function request(path, options = {}) {
  return fetch(base + path, {
    redirect: "error",

    signal: AbortSignal.timeout(8000),

    ...options,

    headers: {
      Origin: origin,
      ...options.headers
    }
  });
}

// ========================================
// ERROR RESPONSE VALIDATION
// ========================================

async function checkError(response, status) {
  assert.equal(response.status, status);

  assert.match(
    response.headers.get("content-type") || "",
    /application\/json/i
  );

  const body = await response.json();

  assert.equal(body.success, false);

  assert.equal(
    typeof body.message,
    "string"
  );

  assert.ok(
    !("stack" in body) &&
      !("sql" in body),
    "Internal error details exposed"
  );
}

// ========================================
// TEST 1 — ENVIRONMENT VALIDATION
// ========================================

test(
  "Configuration accepts local settings and rejects bad inputs",
  () => {
    const env = process.env;

    validateEnv(env);

    assert.equal(
      env.CLIENT_URL,
      origin
    );

    assert.equal(
      Number(env.PORT || 5001),
      5001
    );

    assert.throws(
      () =>
        validateEnv({
          ...env,
          JWT_SECRET: "short"
        }),
      /JWT_SECRET/
    );

    assert.throws(
      () =>
        validateEnv({
          ...env,
          DB_PORT: "0"
        }),
      /DB_PORT/
    );

    assert.throws(
      () =>
        validateEnv({
          ...env,
          NODE_ENV: "production"
        }),
      /HTTPS/
    );
  }
);

// ========================================
// TESTS 2 AND 3 — SERVER HEALTH
// ========================================

for (const path of ["/health", "/ready"]) {
  test(
    path + " responds successfully",
    async () => {
      const response = await request(path);

      assert.equal(
        response.status,
        200
      );

      await response.text();
    }
  );
}

// ========================================
// TEST 4 — PUBLIC HOTELS AND HEADERS
// ========================================

test(
  "Public hotels, browser origin and security headers",
  async () => {
    const response = await request(
      "/hotels?page=1"
    );

    assert.equal(
      response.status,
      200
    );

    const headers = response.headers;

    assert.equal(
      headers.get(
        "access-control-allow-origin"
      ),
      origin
    );

    assert.equal(
      headers.get(
        "access-control-allow-credentials"
      ),
      "true"
    );

    assert.equal(
      headers.get("x-content-type-options"),
      "nosniff"
    );

    assert.equal(
      headers.has("x-powered-by"),
      false
    );

    const data = await response.json();

    assert.ok(
      Array.isArray(data.hotels)
    );
  }
);

// ========================================
// TEST 5 — CORS CONFIGURATION
// ========================================

test(
  "Unapproved browser origin is not granted access",
  async () => {
    const other =
      "https://untrusted.invalid";

    const response = await request(
      "/hotels",
      {
        headers: {
          Origin: other
        }
      }
    );

    assert.ok(
      [200, 403].includes(response.status)
    );

    const allowed = response.headers.get(
      "access-control-allow-origin"
    );

    assert.ok(
      allowed === null ||
        allowed === origin
    );

    await response.text();
  }
);

// ========================================
// TESTS 6 TO 9 — AUTHENTICATION
// ========================================

const protectedRoutes = [
  "/auth/me",
  "/bookings",
  "/hotels/mine",
  "/admin/stats"
];

for (const path of protectedRoutes) {
  test(
    "Guest access denied for " + path,
    async () => {
      const response = await request(path);

      assert.equal(
        response.status,
        401
      );

      assert.match(
        response.headers.get(
          "cache-control"
        ) || "",
        /no-store/i
      );

      await response.text();
    }
  );
}

// ========================================
// TEST 10 — UNKNOWN ROUTES
// ========================================

test(
  "Unknown route returns JSON",
  async () => {
    const response = await request(
      "/phase9-missing"
    );

    await checkError(response, 404);
  }
);

// ========================================
// TESTS 11 AND 12 — JSON VALIDATION
// ========================================

const invalidBodies = [
  [
    400,
    '{"broken":'
  ],

  [
    413,
    JSON.stringify({
      text: "a".repeat(110000)
    })
  ]
];

for (const [status, body] of invalidBodies) {
  test(
    "JSON parser returns " + status,
    async () => {
      const response = await request(
        "/phase9-missing",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body
        }
      );

      await checkError(
        response,
        status
      );
    }
  );
}

// ========================================
// TEST 13 — LOGIN VALIDATION
// ========================================

test(
  "Login rejects an empty form and advertises a rate limit",
  async () => {
    const response = await request(
      "/auth/login",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: "{}"
      }
    );

    assert.ok(
      [400, 401, 422].includes(
        response.status
      ),
      "Login returned " + response.status
    );

    const rateHeaders = [
      "ratelimit",
      "ratelimit-limit",
      "x-ratelimit-limit"
    ];

    assert.ok(
      rateHeaders.some((key) =>
        response.headers.has(key)
      ),
      "Check rate limit headers and middleware order"
    );

    await response.text();
  }
);

// ========================================
// TEST 14 — MYSQL INDEX VALIDATION
// ========================================

test(
  "MySQL booking indexes support inventory and retry checks",
  async () => {
    assert.ok(
      [
        "localhost",
        "127.0.0.1",
        "::1"
      ].includes(process.env.DB_HOST),

      "Run this check with a local database"
    );

    const {
      sequelize
    } = require("../models");

    try {
      const [rows] = await sequelize.query(`
        SELECT
          INDEX_NAME AS idx,
          NON_UNIQUE AS nonUnique,
          GROUP_CONCAT(
            COLUMN_NAME
            ORDER BY SEQ_IN_INDEX
          ) AS cols
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'bookings'
        GROUP BY
          INDEX_NAME,
          NON_UNIQUE
      `);

      const columns = (row) =>
        row.cols
          .toLowerCase()
          .replaceAll("_", "");

      const availabilityIndex = rows.some(
        (row) =>
          /^roomid,status,checkin,checkout(,|$)/
            .test(columns(row))
      );

      assert.ok(
        availabilityIndex,
        "Check the availability index"
      );

      const retryIndex = rows.some(
        (row) =>
          Number(row.nonUnique) === 0 &&
          columns(row) ===
            "userid,idempotencykey"
      );

      assert.ok(
        retryIndex,
        "Check the unique retry index"
      );
    } finally {
      await sequelize.close();
    }
  }
);