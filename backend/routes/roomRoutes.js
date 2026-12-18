const router = require("express").Router();

const room = require("../controllers/roomController");

const auth = require("../middleware/authMiddleware");

const allow = require("../middleware/roleMiddleware");

const AppError = require("../utils/AppError");


// Validate frontend origin

function origin(req, res, next) {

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


// Reusable owner middleware chain

const owner = [
    origin,
    auth,
    allow("owner")
];


// Create room category

router.post(
    "/hotels/:hotelId/rooms",
    ...owner,
    room.create
);


// Get hotel rooms

router.get(
    "/hotels/:hotelId/rooms",
    room.list
);


// Check room availability

router.get(
    "/rooms/:roomId/availability",
    room.availability
);


// Get room details

router.get(
    "/rooms/:roomId",
    room.details
);


// Update room

router.patch(
    "/rooms/:roomId",
    ...owner,
    room.update
);


// Deactivate room

router.delete(
    "/rooms/:roomId",
    ...owner,
    room.remove
);


module.exports = router;