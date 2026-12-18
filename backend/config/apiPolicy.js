// ========================================
// ENVIRONMENT VALIDATION
// ========================================

function validateEnv(env) {
  const required = [
    "DB_HOST",
    "DB_NAME",
    "DB_USER",
    "CLIENT_URL",
    "JWT_SECRET"
  ];

  for (const key of required) {
    if (!env[key]?.trim()) {
      throw new Error(
        `Missing environment variable: ${key}`
      );
    }
  }

  // Validate JWT secret

  if (!/^[a-f\d]{64}$/i.test(env.JWT_SECRET)) {
    throw new Error(
      "JWT_SECRET must contain 64 hex characters"
    );
  }

  // Validate backend and database ports

  for (const key of ["PORT", "DB_PORT"]) {
    if (
      env[key] !== undefined &&
      (
        !/^\d+$/.test(env[key]) ||
        Number(env[key]) < 1 ||
        Number(env[key]) > 65535
      )
    ) {
      throw new Error(`Invalid ${key}`);
    }
  }

  // Validate frontend URL

  const client = URL.parse(env.CLIENT_URL);

  if (
    !client ||
    !["http:", "https:"].includes(
      client.protocol
    ) ||
    client.origin !== env.CLIENT_URL
  ) {
    throw new Error(
      "CLIENT_URL must be an origin without a trailing slash"
    );
  }

  // Production configuration

  if (env.NODE_ENV === "production") {
    if (client.protocol !== "https:") {
      throw new Error(
        "Use HTTPS for CLIENT_URL"
      );
    }

    if (!env.DB_PASSWORD) {
      throw new Error(
        "Missing DB_PASSWORD"
      );
    }
  }
}

// ========================================
// API SECURITY MIDDLEWARE
// ========================================

function install(app) {
  validateEnv(process.env);

  // Hide Express technology header

  app.disable("x-powered-by");

  // Prevent caching of private API responses

  app.use("/api", (req, res, next) => {
    const privatePath =
      /^\/(auth|admin|bookings|owner-applications|hotels\/(mine|pending))(\/|$)/i;

    if (
      req.headers.cookie ||
      req.headers.authorization ||
      privatePath.test(req.path)
    ) {
      res.set(
        "Cache-Control",
        "no-store"
      );
    }

    next();
  });

  // Handle body parsing errors

  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }

    if (err.type === "entity.parse.failed") {
      return res.status(400).json({
        success: false,
        message: "Invalid JSON format"
      });
    }

    if (err.type === "entity.too.large") {
      return res.status(413).json({
        success: false,
        message: "Request body too large"
      });
    }

    next(err);
  });
}

module.exports = {
  install,
  validateEnv
};