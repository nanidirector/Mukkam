const test = require("node:test");
const assert = require("node:assert/strict");

const {
    countNights
} = require("../utils/dateUtils");

const {
    availableRooms,
    totalPricePaise
} = require("../services/availabilityService");

const start = "2027-01-10";
const end = "2027-01-14";


test("Same-day turnover leaves three rooms free", () => {

    const bookings = [
        {
            checkIn: start,
            checkOut: "2027-01-12",
            roomsBooked: 6
        },
        {
            checkIn: "2027-01-12",
            checkOut: end,
            roomsBooked: 7
        }
    ];

    assert.equal(
        availableRooms(10, bookings, start, end),
        3
    );
});


test("The busiest night limits the stay", () => {

    const bookings = [
        {
            checkIn: "2027-01-08",
            checkOut: "2027-01-12",
            roomsBooked: 6
        },
        {
            checkIn: "2027-01-11",
            checkOut: "2027-01-15",
            roomsBooked: 3
        }
    ];

    assert.equal(
        availableRooms(10, bookings, start, end),
        1
    );
});


test("Invalid dates are rejected", () => {

    assert.throws(
        () => countNights(start, start),
        /Check-out/
    );

    assert.throws(
        () => countNights("2027-02-30", "2027-03-03"),
        /Invalid/
    );
});


test("Three rooms for four nights at Rs 2500 cost Rs 30000", () => {

    assert.equal(
        totalPricePaise(
            250000,
            3,
            countNights(start, end)
        ),
        "3000000"
    );
});