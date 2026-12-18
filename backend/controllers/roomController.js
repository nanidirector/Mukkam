const rooms = require("../services/roomService");

const {
    checkAvailability
} = require("../services/availabilityService");

const wrap = require("../utils/asyncHandler");

const AppError = require("../utils/AppError");


// Validate numeric URL parameters

function number(value) {

    if (
        typeof value !== "string" ||
        !/^[1-9]\d*$/.test(value) ||
        Number(value) > 4294967295
    ) {

        throw new AppError(
            "Use a positive integer for IDs, rooms and guests",
            400
        );
    }

    return Number(value);
}


// Create room

exports.create = wrap(async (req, res) => {

    const room = await rooms.create(

        req.user.id,

        number(req.params.hotelId),

        req.body
    );

    res.status(201).json({

        success: true,

        room
    });
});


// Retrieve hotel rooms

exports.list = wrap(async (req, res) => {

    const rows = await rooms.list(
        number(req.params.hotelId)
    );

    res.status(200).json({

        success: true,

        rooms: rows
    });
});


// Retrieve individual room

exports.details = wrap(async (req, res) => {

    const room = await rooms.details(
        number(req.params.roomId)
    );

    res.status(200).json({

        success: true,

        room
    });
});


// Update room

exports.update = wrap(async (req, res) => {

    const room = await rooms.update(

        req.user.id,

        number(req.params.roomId),

        req.body
    );

    res.status(200).json({

        success: true,

        room
    });
});


// Deactivate room

exports.remove = wrap(async (req, res) => {

    await rooms.update(

        req.user.id,

        number(req.params.roomId),

        {
            isActive: false
        }
    );

    res.status(200).json({

        success: true,

        message: "Room type deactivated"
    });
});


// Check room availability

exports.availability = wrap(async (req, res) => {

    const {
        checkIn,
        checkOut,
        guests,
        roomsBooked
    } = req.query;

    const quote = await checkAvailability({

        roomId: number(req.params.roomId),

        checkIn,

        checkOut,

        guests: number(guests),

        roomsBooked: number(roomsBooked)
    });

    res.set("Cache-Control", "no-store");

    res.status(200).json({

        success: true,

        ...quote
    });
});