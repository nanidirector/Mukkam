const test = require("node:test");
const assert = require("node:assert/strict");

const { randomUUID } = require("node:crypto");

const bcrypt = require("bcrypt");


// Run only against the dedicated testing database

const enabled =
    process.env.NODE_ENV === "test" &&
    process.env.DB_NAME === "staytrail_test";


test("StayTrail booking flow", {

    skip: enabled
        ? false
        : "Set NODE_ENV=test and DB_NAME=staytrail_test"

}, async t => {

    const {
        sequelize,
        User,
        Hotel,
        Room,
        Booking
    } = require("../models");

    const {
        createBooking,
        cancelBooking
    } = require("../services/bookingService");

    const {
        todayInIndia
    } = require("../utils/dateUtils");


    // Generate temporary test customers

    const run = randomUUID();

    const passwordHash = await bcrypt.hash(
        randomUUID(),
        10
    );

    const customerData = i => ({
        name: "Test customer " + i,
        email: run + "-" + i + "@example.com",
        role: "customer",
        passwordHash
    });

    const accounts = Array.from(
        { length: 100 },
        (_, i) => customerData(i)
    );

    accounts.push({
        ...customerData("owner"),
        role: "owner"
    });

    const emails = accounts.map(user => user.email);

    let hotel;


    // Verify the database before inserting test records

    try {

        const [rows] = await sequelize.query(
            "SELECT DATABASE() AS db"
        );

        assert.equal(
            rows[0].db,
            "staytrail_test",
            "Wrong database. Stopping before inserts."
        );

        const [tables] = await sequelize.query(
            "SELECT ENGINE AS engine " +
            "FROM information_schema.tables " +
            "WHERE table_schema = DATABASE() " +
            "AND table_name IN " +
            "('users','hotels','rooms','bookings')"
        );

        assert.equal(
            tables.length,
            4,
            "Apply the four existing migrations first"
        );

        assert.ok(
            tables.every(row => row.engine === "InnoDB"),
            "Use InnoDB for all four tables"
        );

    } catch (error) {

        await sequelize.close();

        throw error;
    }


    // Remove temporary test records after completion

    t.after(async () => {

        try {

            if (hotel) {

                const rooms = await Room.findAll({
                    where: {
                        hotelId: hotel.id
                    },
                    attributes: ["id"]
                });

                const ids = rooms.map(room => room.id);

                if (ids.length) {

                    await Booking.destroy({
                        where: {
                            roomId: ids
                        }
                    });

                    await Room.destroy({
                        where: {
                            id: ids
                        }
                    });
                }

                await Hotel.destroy({
                    where: {
                        id: hotel.id
                    }
                });
            }

            await User.destroy({
                where: {
                    email: emails
                }
            });

        } finally {

            await sequelize.close();
        }
    });


    // Insert test accounts

    await User.bulkCreate(accounts, {
        validate: true
    });

    const users = await User.findAll({
        where: {
            email: emails
        }
    });

    const owner = users.find(
        user => user.role === "owner"
    );

    const customers = users.filter(
        user => user.role === "customer"
    );

    assert.equal(customers.length, 100);


    // Create a temporary hotel

    hotel = await Hotel.create({

        ownerId: owner.id,
        name: "Test Hotel",
        description: "Test only",
        address: "Test Road",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "411001",
        status: "approved"
    });


    // Generate future booking dates

    const reference = Date.now();

    const dateInDays = days =>
        todayInIndia(
            new Date(reference + days * 86400000)
        );


    // Create room inventory for each test

    async function newRequest(name) {

        const room = await Room.create({

            hotelId: hotel.id,
            name,
            bedType: "queen",
            totalRooms: 1,
            maxGuests: 2,
            pricePerNightPaise: 250000
        });

        return {

            roomId: room.id,
            checkIn: dateInDays(7),
            checkOut: dateInDays(9),
            roomsBooked: 1,
            guests: 2,
            idempotencyKey: randomUUID()
        };
    }


    const [a, b] = customers;

    const countFor = input => Booking.count({
        where: {
            roomId: input.roomId
        }
    });


    // Test 1 — Prevent double booking

    await t.test(
        "100 customers, one available room, one winner",
        async () => {

            const input = await newRequest("Last room");

            const results = await Promise.allSettled(

                customers.map(user =>
                    createBooking(user.id, {
                        ...input,
                        idempotencyKey: randomUUID()
                    })
                )
            );

            const wins = results.filter(
                result => result.status === "fulfilled"
            );

            const errors = results.filter(
                result => result.status === "rejected"
            );

            assert.equal(wins.length, 1);
            assert.equal(errors.length, 99);

            for (const error of errors) {

                assert.equal(
                    error.reason.statusCode,
                    409,
                    error.reason.message
                );

                assert.match(
                    error.reason.message,
                    /Not enough rooms/
                );
            }

            assert.equal(await countFor(input), 1);
        }
    );


    // Test 2 — Prevent duplicate booking requests

    await t.test(
        "100 identical requests return one ID and 99 replays",
        async () => {

            const input = await newRequest("Retry");

            const responses = await Promise.all(

                Array.from(
                    { length: 100 },
                    () => createBooking(a.id, input)
                )
            );

            const uniqueIds = new Set(
                responses.map(result => result.booking.id)
            );

            assert.equal(uniqueIds.size, 1);

            assert.equal(
                responses.filter(result => result.replayed).length,
                99
            );

            assert.equal(await countFor(input), 1);

            await assert.rejects(

                createBooking(a.id, {
                    ...input,
                    guests: 1
                }),

                {
                    statusCode: 409
                }
            );
        }
    );


    // Test 3 — Price protection and cancellation

    await t.test(
        "Server prices, owner-only cancellation and rebooking",
        async () => {

            const input = await newRequest("Cancel");

            const { booking } = await createBooking(a.id, {

                ...input,

                totalAmountPaise: "1",
                pricePerNightPaise: 1,
                userId: b.id
            });

            assert.equal(booking.userId, a.id);

            assert.equal(
                String(booking.totalAmountPaise),
                "500000"
            );

            await assert.rejects(
                cancelBooking(b.id, booking.id),
                { statusCode: 404 }
            );

            await cancelBooking(a.id, booking.id);

            const repeat = await cancelBooking(
                a.id,
                booking.id
            );

            assert.equal(repeat.status, "cancelled");

            assert.ok(repeat.cancelledAt);

            const old = await createBooking(a.id, input);

            assert.equal(old.booking.status, "cancelled");
            assert.equal(old.replayed, true);

            const next = await createBooking(b.id, {

                ...input,
                idempotencyKey: randomUUID()
            });

            assert.equal(
                next.booking.status,
                "confirmed"
            );
        }
    );


    // Test 4 — Cancellation deadline

    await t.test(
        "Cancellation closes on the check-in date in India",
        async () => {

            const input = await newRequest("Same-day");

            const { booking } = await createBooking(a.id, {

                ...input,

                checkIn: todayInIndia(),
                checkOut: dateInDays(1)
            });

            await assert.rejects(

                cancelBooking(a.id, booking.id),

                {
                    statusCode: 409
                }
            );
        }
    );


    // Test 5 — Verify transaction rollback

    await t.test(
        "An error after INSERT rolls back the entire reservation",
        async () => {

            const input = await newRequest("Rollback");

            Booking.addHook("afterCreate", run, () => {

                throw new Error("Simulated failure");
            });

            try {

                await assert.rejects(
                    createBooking(a.id, input),
                    /Simulated failure/
                );

            } finally {

                Booking.removeHook("afterCreate", run);
            }

            assert.equal(await countFor(input), 0);

            const result = await createBooking(a.id, input);

            assert.equal(result.replayed, false);
        }
    );
});