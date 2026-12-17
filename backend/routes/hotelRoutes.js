const router = require("express").Router();

const hotel = require("../controllers/hotelController");

const auth = require("../middleware/authMiddleware");

const allow = require("../middleware/roleMiddleware");

const AppError = require("../utils/AppError");


// Validate the requesting frontend origin

function trustedOrigin(req, res, next) {

    if (
        !process.env.CLIENT_URL ||
        req.get("Origin") !== process.env.CLIENT_URL
    ) {

        return next(
            new AppError("Origin not allowed", 403)
        );
    }

    next();
}


// Public hotel listing

router.get(
    "/",
    hotel.search
);


// Owner's hotels

router.get(
    "/mine",
    auth,
    allow("owner"),
    hotel.mine
);


// Admin pending approvals

router.get(
    "/pending",
    auth,
    allow("admin"),
    hotel.pending
);


// Public hotel details

router.get(
    "/:id",
    hotel.details
);


// Create hotel

router.post(
    "/",
    trustedOrigin,
    auth,
    allow("owner"),
    hotel.create
);


// Approve or reject hotel

router.patch(
    "/:id/status",
    trustedOrigin,
    auth,
    allow("admin"),
    hotel.review
);


module.exports = router;