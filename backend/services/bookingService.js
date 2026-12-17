const { Transaction, Validator } = require("sequelize");

const {
    sequelize,
    User,
    Room,
    Booking
} = require("../models");

const {
    checkAvailability
} = require("./availabilityService");

const { todayInIndia } = require("../utils/dateUtils");

const AppError = require("../utils/AppError");


// Configure transaction isolation

const options = {
    isolationLevel:
        Transaction.ISOLATION_LEVELS.READ_COMMITTED
};


// Verify customer and start transaction

async function withCustomer(userId, work) {

    if (!Number.isSafeInteger(userId) || userId < 1) {
        throw new AppError("Sign in required", 401);
    }

    return sequelize.transaction(options, async t => {

        const user = await User.findOne({

            attributes: ["id"],

            where: {
                id: userId,
                role: "customer",
                isActive: true
            },

            transaction: t,
            lock: true
        });

        if (!user) {
            throw new AppError(
                "Customer access required",
                403
            );
        }

        return work(t);

    }).catch(error => {

        const code = error.original?.code;

        if (
            code === "ER_LOCK_DEADLOCK" ||
            code === "ER_LOCK_WAIT_TIMEOUT"
        ) {
            throw new AppError(
                "Inventory is busy. Retry the same request.",
                503
            );
        }

        throw error;
    });
}


// Lock room inventory

async function lockRoom(roomId, t) {

    if (!Number.isSafeInteger(roomId) || roomId < 1) {
        throw new AppError("Invalid room ID", 400);
    }

    const room = await Room.findByPk(roomId, {

        attributes: ["id"],

        transaction: t,

        lock: true
    });

    if (!room) {
        throw new AppError("Room not found", 404);
    }
}


// Create a new booking

async function createBooking(userId, input) {

    const key = input?.idempotencyKey;

    if (
        typeof key !== "string" ||
        !Validator.isUUID(key, 4)
    ) {
        throw new AppError(
            "A UUID v4 idempotency key is required",
            400
        );
    }

    const idempotencyKey = key.toLowerCase();

    const {
        roomId,
        checkIn,
        checkOut,
        roomsBooked,
        guests
    } = input;

    const stay = {
        roomId,
        checkIn,
        checkOut,
        roomsBooked,
        guests
    };

    return withCustomer(userId, async t => {

        // Check whether this request was already processed

        const existing = await Booking.findOne({

            where: {
                userId,
                idempotencyKey
            },

            transaction: t
        });

        if (existing) {

            const hasDifferentDetails = Object.keys(stay)
                .some(k => existing[k] !== stay[k]);

            if (hasDifferentDetails) {
                throw new AppError(
                    "Key already used for a different booking",
                    409
                );
            }

            return {
                booking: existing,
                replayed: true
            };
        }

        // Prevent concurrent bookings for the same inventory

        await lockRoom(roomId, t);

        // Recalculate availability inside the transaction

        const quote = await checkAvailability(stay, t);

        if (!quote.canBook) {
            throw new AppError(
                "Not enough rooms available",
                409
            );
        }

        // Create the booking using server-calculated prices

        const booking = await Booking.create(
            {
                ...stay,

                userId,

                idempotencyKey,

                pricePerNightPaise:
                    quote.pricePerNightPaise,

                totalAmountPaise:
                    quote.totalAmountPaise,

                status: "confirmed"
            },
            {
                transaction: t
            }
        );

        return {
            booking,
            replayed: false
        };
    });
}


// Cancel an existing booking

async function cancelBooking(userId, bookingId) {

    if (
        !Number.isSafeInteger(bookingId) ||
        bookingId < 1
    ) {
        throw new AppError("Invalid booking ID", 400);
    }

    return withCustomer(userId, async t => {

        const booking = await Booking.findOne({

            where: {
                id: bookingId,
                userId
            },

            transaction: t
        });

        if (!booking) {
            throw new AppError("Booking not found", 404);
        }

        await lockRoom(booking.roomId, t);

        // Read the latest booking status after obtaining the lock

        await booking.reload({
            transaction: t,
            lock: true
        });

        // Handle repeated cancellation requests

        if (booking.status === "cancelled") {
            return booking;
        }

        // Validate cancellation eligibility

        if (
            booking.status !== "confirmed" ||
            booking.checkIn <= todayInIndia()
        ) {
            throw new AppError(
                "Cancellation is closed",
                409
            );
        }

        return booking.update(
            {
                status: "cancelled",
                cancelledAt: new Date()
            },
            {
                transaction: t
            }
        );
    });
}


module.exports = {
    createBooking,
    cancelBooking
};