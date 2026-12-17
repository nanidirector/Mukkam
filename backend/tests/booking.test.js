const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const { Booking } = require("../models");

function createBookingData() {
    return {
        userId: 1,
        roomId: 1,
        checkIn: "2027-01-10",
        checkOut: "2027-01-13",
        roomsBooked: 2,
        guests: 4,
        pricePerNightPaise: 250000,
        totalAmountPaise: 1500000,
        idempotencyKey: randomUUID()
    };
}

test("Valid booking should pass validation", async () => {

    const booking = Booking.build(createBookingData());

    await assert.doesNotReject(
        () => booking.validate()
    );
});

test("Check-out before check-in should fail", async () => {

    const data = createBookingData();

    data.checkOut = "2027-01-09";

    const booking = Booking.build(data);

    await assert.rejects(
        () => booking.validate(),
        /Check-out must be after check-in/
    );
});

test("Same-day check-in and check-out should fail", async () => {

    const data = createBookingData();

    data.checkOut = data.checkIn;

    const booking = Booking.build(data);

    await assert.rejects(
        () => booking.validate(),
        /Check-out must be after check-in/
    );
});

test("Zero rooms should fail validation", async () => {

    const data = createBookingData();

    data.roomsBooked = 0;

    const booking = Booking.build(data);

    await assert.rejects(
        () => booking.validate()
    );
});