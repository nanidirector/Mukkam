const express = require("express");

const { rateLimit } = require("express-rate-limit");

const auth = require("../controllers/authController");

const requireAuth = require("../middleware/authMiddleware");

const AppError = require("../utils/AppError");

const router = express.Router();


// Rate limiting

const limit = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 15,

    message: {

        success: false,

        message: "Too many attempts. Try again later."
    }
});


// Protect authentication requests

router.use((req, res, next) => {

    res.set("Cache-Control", "no-store");

    if (
        req.method === "POST" &&
        (
            !process.env.CLIENT_URL ||
            req.get("Origin") !== process.env.CLIENT_URL
        )
    ) {

        return next(
            new AppError("Origin not allowed", 403)
        );
    }

    next();
});


// Public routes

router.post(
    "/register",
    limit,
    auth.register
);

router.post(
    "/login",
    limit,
    auth.login
);


// Protected routes

router.get(
    "/me",
    requireAuth,
    auth.me
);

router.post(
    "/logout",
    requireAuth,
    auth.logout
);


module.exports = router;