const {
    Op,
    Transaction
} = require("sequelize");

const {
    sequelize,
    Hotel,
    Room,
    Booking
} = require("../models");

const {
    peakOccupancy
} = require("./availabilityService");

const {
    todayInIndia
} = require("../utils/dateUtils");

const AppError = require("../utils/AppError");


// Public hotel conditions

const published = {
    status: "approved",
    isActive: true
};


// Publicly visible room fields

const fields = [
    "id",
    "hotelId",
    "name",
    "description",
    "pricePerNightPaise",
    "maxGuests",
    "bedType"
];


// Supported bed types

const beds = [
    "single",
    "double",
    "queen",
    "king",
    "twin"
];


// Validate room creation and update data

function validate(body, partial = false) {

    const numbers = [
        "pricePerNightPaise",
        "totalRooms",
        "maxGuests"
    ];

    const required = [
        "name",
        "bedType",
        ...numbers
    ];

    const allowed = [
        ...required,
        "description"
    ];

    if (partial) {
        allowed.push("isActive");
    }

    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
    ) {

        throw new AppError(
            "Send a JSON object",
            400
        );
    }

    const keys = Object.keys(body);

    if (
        !keys.length ||
        keys.some(k => !allowed.includes(k))
    ) {

        throw new AppError(
            "Empty request or unsupported field",
            400
        );
    }

    if (
        !partial &&
        required.some(k => !keys.includes(k))
    ) {

        throw new AppError(
            "Missing required room fields",
            400
        );
    }

    const data = { ...body };

    // Validate numeric fields

    for (const key of numbers) {

        if (
            key in data &&
            (
                !Number.isInteger(data[key]) ||
                data[key] < 1 ||
                data[key] > 4294967295
            )
        ) {

            throw new AppError(
                "Invalid " + key,
                400
            );
        }
    }

    // Validate room name

    if ("name" in data) {

        if (
            typeof data.name !== "string" ||
            data.name.trim().length < 2 ||
            data.name.trim().length > 100
        ) {

            throw new AppError(
                "Room name must be 2 to 100 characters",
                400
            );
        }

        data.name = data.name.trim();
    }

    // Validate description

    if (
        data.description != null &&
        (
            typeof data.description !== "string" ||
            data.description.length > 5000
        )
    ) {

        throw new AppError(
            "Invalid description",
            400
        );
    }

    // Validate bed type

    if (
        "bedType" in data &&
        !beds.includes(data.bedType)
    ) {

        throw new AppError(
            "Invalid bed type",
            400
        );
    }

    // Validate room activation status

    if (
        "isActive" in data &&
        typeof data.isActive !== "boolean"
    ) {

        throw new AppError(
            "isActive must be a boolean",
            400
        );
    }

    return data;
}


// Create a room category

async function create(ownerId, hotelId, body) {

    const data = validate(body);

    return sequelize.transaction(async t => {

        const hotel = await Hotel.findOne({

            where: {
                id: hotelId,
                ownerId,
                ...published
            },

            transaction: t,
            lock: true
        });

        if (!hotel) {

            throw new AppError(
                "Approved hotel not found",
                404
            );
        }

        return Room.create(
            {
                ...data,
                hotelId
            },
            {
                transaction: t
            }
        );
    });
}


// Retrieve all active rooms for a hotel

async function list(hotelId) {

    const hotel = await Hotel.findOne({

        where: {
            id: hotelId,
            ...published
        },

        attributes: ["id"],

        include: [
            {
                association: "rooms",

                attributes: fields,

                where: {
                    isActive: true
                },

                required: false
            }
        ]
    });

    if (!hotel) {

        throw new AppError(
            "Hotel not found",
            404
        );
    }

    return hotel.rooms;
}


// Retrieve individual room details

async function details(id) {

    const room = await Room.findOne({

        where: {
            id,
            isActive: true
        },

        attributes: fields,

        include: [
            {
                association: "hotel",

                where: published,

                required: true,

                attributes: []
            }
        ]
    });

    if (!room) {

        throw new AppError(
            "Room not found",
            404
        );
    }

    return room;
}


// Update room details and inventory

async function update(ownerId, id, body) {

    const data = validate(body, true);

    const options = {

        isolationLevel:
            Transaction.ISOLATION_LEVELS.READ_COMMITTED
    };

    return sequelize.transaction(options, async t => {

        // Verify ownership and lock the room

        const room = await Room.findOne({

            where: {
                id
            },

            include: [
                {
                    association: "hotel",

                    attributes: [],

                    required: true,

                    where: {
                        ownerId,
                        ...published
                    }
                }
            ],

            transaction: t,

            lock: true
        });

        if (!room) {

            throw new AppError(
                "Room not found",
                404
            );
        }

        // Check whether the update reduces capacity

        const reducingRooms =
            (data.totalRooms ?? room.totalRooms)
            < room.totalRooms;

        const reducingGuests =
            (data.maxGuests ?? room.maxGuests)
            < room.maxGuests;

        if (
            data.isActive === false ||
            reducingRooms ||
            reducingGuests
        ) {

            const today = todayInIndia();

            // Find ongoing and upcoming reservations

            const stays = await Booking.findAll({

                where: {

                    roomId: id,

                    status: "confirmed",

                    checkOut: {
                        [Op.gt]: today
                    }
                },

                attributes: [
                    "checkIn",
                    "checkOut",
                    "roomsBooked",
                    "guests"
                ],

                raw: true,

                transaction: t
            });

            // Prevent deactivation of reserved rooms

            if (
                data.isActive === false &&
                stays.length
            ) {

                throw new AppError(
                    "This room type has confirmed stays",
                    409
                );
            }

            // Prevent inventory reduction below peak demand

            if (
                "totalRooms" in data &&
                data.totalRooms <
                    peakOccupancy(stays, today)
            ) {

                throw new AppError(
                    "Inventory would be below confirmed demand",
                    409
                );
            }

            // Protect existing guest capacity

            if (
                "maxGuests" in data &&
                stays.some(
                    b => Math.ceil(
                        b.guests / b.roomsBooked
                    ) > data.maxGuests
                )
            ) {

                throw new AppError(
                    "A confirmed stay needs more guest capacity",
                    409
                );
            }
        }

        return room.update(
            data,
            {
                transaction: t
            }
        );
    });
}


module.exports = {
    create,
    list,
    details,
    update
};