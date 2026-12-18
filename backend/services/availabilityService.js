const { Op } = require("sequelize");
const { Room, Booking } = require("../models");

const AppError = require("../utils/AppError");

const {
    countNights,
    todayInIndia
} = require("../utils/dateUtils");


// Calculate minimum available inventory

// Find the maximum number of occupied rooms

function peakOccupancy(
    bookings,
    checkIn,
    checkOut = "9999-12-31"
) {

    const changes = new Map();

    for (const b of bookings) {

        const start =
            b.checkIn < checkIn
                ? checkIn
                : b.checkIn;

        const end =
            b.checkOut > checkOut
                ? checkOut
                : b.checkOut;

        if (start >= end) {
            continue;
        }

        changes.set(
            start,
            (changes.get(start) ?? 0) + b.roomsBooked
        );

        changes.set(
            end,
            (changes.get(end) ?? 0) - b.roomsBooked
        );
    }

    let occupied = 0;
    let peak = 0;

    for (const date of [...changes.keys()].sort()) {

        occupied += changes.get(date);

        peak = Math.max(peak, occupied);
    }

    return peak;
}


// Calculate remaining room inventory

function availableRooms(
    totalRooms,
    bookings,
    checkIn,
    checkOut
) {

    const peak = peakOccupancy(
        bookings,
        checkIn,
        checkOut
    );

    return Math.max(0, totalRooms - peak);
}

// Calculate booking price

function totalPricePaise(price, rooms, nights) {

    return (
        BigInt(price) *
        BigInt(rooms) *
        BigInt(nights)
    ).toString();
}


// Check room availability

async function checkAvailability(input, transaction) {

    const {
        roomId,
        checkIn,
        checkOut,
        roomsBooked,
        guests
    } = input;

    const nights = countNights(checkIn, checkOut);

    // Prevent past bookings

    if (checkIn < todayInIndia()) {
        throw new AppError(
            "Check-in cannot be in the past",
            400
        );
    }

    // Validate numeric inputs

    for (const value of [roomId, roomsBooked, guests]) {

        if (!Number.isSafeInteger(value) || value < 1) {

            throw new AppError(
                "Room ID, rooms and guests must be positive integers",
                400
            );
        }
    }

    // Find room and verify hotel status

    const room = await Room.findOne({
        where: {
            id: roomId,
            isActive: true
        },

        include: [
            {
                association: "hotel",
                required: true,
                attributes: [],

                where: {
                    status: "approved",
                    isActive: true
                }
            }
        ],

        transaction
    });

    if (!room) {
        throw new AppError(
            "Room type unavailable",
            404
        );
    }

    // Verify guest capacity

    if (Math.ceil(guests / room.maxGuests) > roomsBooked) {

        throw new AppError(
            "Too many guests for the requested rooms",
            400
        );
    }

    // Find overlapping confirmed bookings

    const bookings = await Booking.findAll({

        attributes: [
            "checkIn",
            "checkOut",
            "roomsBooked"
        ],

        where: {
            roomId,
            status: "confirmed",

            checkIn: {
                [Op.lt]: checkOut
            },

            checkOut: {
                [Op.gt]: checkIn
            }
        },

        raw: true,
        transaction
    });

    // Calculate remaining inventory

    const remaining = availableRooms(
        room.totalRooms,
        bookings,
        checkIn,
        checkOut
    );

    return {
        nights,

        availableRooms: remaining,

        canBook: remaining >= roomsBooked,

        pricePerNightPaise: room.pricePerNightPaise,

        totalAmountPaise: totalPricePaise(
            room.pricePerNightPaise,
            roomsBooked,
            nights
        )
    };
}

module.exports = {
    availableRooms,
    totalPricePaise,
    checkAvailability,
    peakOccupancy
};