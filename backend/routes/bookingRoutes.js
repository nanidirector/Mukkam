require("dotenv").config({ quiet: true });

const r = require("express").Router();

const { DataTypes: D } = require("sequelize");

const {
    sequelize: db,
    User,
    Hotel,
    Room,
    Booking
} = require("../models");

const {
    createBooking,
    cancelBooking
} = require("../services/bookingService");

const { todayInIndia } = require("../utils/dateUtils");

const auth = require("../middleware/authMiddleware");
const allow = require("../middleware/roleMiddleware");
const wrap = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");

const sharp = require("sharp");

const upload = require("multer")({
    limits: {
        fileSize: 2000000,
        files: 1,
        parts: 3
    }
});


// ========================================
// ADDITIONAL DATABASE MODELS
// ========================================

const fk = model => ({
    type: D.INTEGER.UNSIGNED,
    allowNull: false,
    references: {
        model,
        key: "id"
    },
    onDelete: "RESTRICT"
});

const model = (name, fields) => db.define(
    name,
    fields,
    {
        tableName: name,
        underscored: true
    }
);

const Application = model("owner_applications", {
    userId: {
        ...fk(User),
        primaryKey: true
    },
    status: D.STRING(12)
});

const Payment = model("payments", {
    bookingId: {
        ...fk(Booking),
        primaryKey: true
    },
    amount: D.BIGINT.UNSIGNED,
    method: D.STRING(12),
    paidAt: D.DATE,
    reference: {
        type: D.UUID,
        defaultValue: D.UUIDV4,
        unique: true
    }
});

const Review = model("reviews", {
    bookingId: {
        ...fk(Booking),
        primaryKey: true
    },
    hotelId: fk(Hotel),
    rating: D.INTEGER,
    comment: D.STRING(500)
});

const Info = model("hotel_info", {
    hotelId: {
        ...fk(Hotel),
        primaryKey: true
    },
    amenities: D.JSON
});

const Photo = model("hotel_images", {
    hotelId: fk(Hotel),
    image: D.BLOB("medium")
});

Booking.hasOne(Payment, {
    as: "payment",
    foreignKey: "bookingId"
});


// ========================================
// COMMON VALIDATION
// ========================================

function check(ok, msg, code = 400) {
    if (!ok) {
        throw new AppError(msg, code);
    }
}


// ========================================
// DATABASE AND DEMO ROOM SETUP
// ========================================

async function setup() {

    for (const table of [
        Application,
        Payment,
        Review,
        Info,
        Photo
    ]) {
        await table.sync();
    }

    const id = process.argv[2];

    if (!id) return;

    check(
        process.env.NODE_ENV === "development" &&
        /^[1-9]\d*$/.test(id),
        "Use a valid hotel ID in development only"
    );

    const hotel = await Hotel.findOne({
        where: {
            id,
            status: "approved",
            isActive: true
        }
    });

    check(hotel, "Check your approved hotel ID");

    const categories = [
        ["Standard", 1200, 20, 2, "double"],
        ["Deluxe", 2500, 10, 3, "queen"],
        ["Premium", 3500, 5, 3, "king"],
        ["Suite", 8000, 2, 4, "king"]
    ];

    for (const [
        name,
        price,
        totalRooms,
        maxGuests,
        bedType
    ] of categories) {

        await Room.findOrCreate({

            where: {
                hotelId: hotel.id,
                name
            },

            defaults: {
                pricePerNightPaise: price * 100,
                totalRooms,
                maxGuests,
                bedType
            }
        });
    }
}

if (require.main === module) {

    setup()
        .then(() => console.log("StayTrail ready"))
        .catch(error => {
            console.error(error.message);
            process.exitCode = 1;
        })
        .finally(() => db.close());
}


// ========================================
// COMMON MIDDLEWARE
// ========================================

r.param("id", (req, res, next, value) => {

    if (
        !/^[1-9]\d*$/.test(value) ||
        Number(value) > 4294967295
    ) {
        return next(new AppError("Invalid ID", 400));
    }

    req.id = Number(value);

    next();
});

r.use((req, res, next) => {

    res.set("Cache-Control", "no-store");

    if (
        !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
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

const customer = [auth, allow("customer")];
const owner = [auth, allow("owner")];
const admin = [auth, allow("admin")];


// ========================================
// CREATE BOOKING
// ========================================

r.post("/bookings", ...customer, wrap(async (req, res) => {

    const result = await createBooking(
        req.user.id,
        req.body
    );

    res.status(result.replayed ? 200 : 201)
        .json(result);
}));


// ========================================
// CANCEL BOOKING
// ========================================

r.patch("/bookings/:id/cancel", ...customer,
    wrap(async (req, res) => {

        const booking = await cancelBooking(
            req.user.id,
            req.id
        );

        res.json({ booking });
    })
);


// ========================================
// BOOKING HISTORY
// ========================================

function scope(user) {

    return {

        where: user.role === "customer"
            ? { userId: user.id }
            : {},

        attributes: {
            exclude: ["idempotencyKey"]
        },

        include: [
            {
                association: "payment",

                attributes: [
                    "method",
                    "paidAt",
                    "amount"
                ]
            },

            {
                association: "room",

                required: true,

                attributes: ["name", "hotelId"],

                include: [
                    {
                        association: "hotel",

                        attributes: ["id", "name"],

                        required: true,

                        where: user.role === "owner"
                            ? { ownerId: user.id }
                            : {}
                    }
                ]
            }
        ]
    };
}

r.get("/bookings", auth, wrap(async (req, res) => {

    const page = Number(req.query.page ?? 1);

    check(
        Number.isInteger(page) &&
        page >= 1 &&
        page <= 10000,
        "Invalid page"
    );

    const bookings = await Booking.findAll({

        ...scope(req.user),

        limit: 20,

        offset: (page - 1) * 20,

        order: [["id", "DESC"]]
    });

    res.json({
        page,
        bookings
    });
}));

r.get("/bookings/:id", auth, wrap(async (req, res) => {

    const query = scope(req.user);

    query.where.id = req.id;

    const booking = await Booking.findOne(query);

    check(booking, "Booking not found", 404);

    res.json({ booking });
}));


// ========================================
// OPTIONAL RAZORPAY INTEGRATION
// ========================================

async function gateway(path, body) {

    const key = process.env.RAZORPAY_KEY_ID;

    const secret = process.env.RAZORPAY_KEY_SECRET;

    check(
        key && secret,
        "Online checkout is disabled",
        503
    );

    const token = Buffer.from(
        key + ":" + secret
    ).toString("base64");

    const response = await fetch(
        "https://api.razorpay.com/v1/payment_links" + path,
        {
            method: body ? "POST" : "GET",

            signal: AbortSignal.timeout(8000),

            headers: {
                Authorization: "Basic " + token,
                "Content-Type": "application/json"
            },

            body: JSON.stringify(body)
        }
    ).catch(() => null);

    check(
        response?.ok,
        "Payment provider unavailable. Retry later.",
        502
    );

    return response.json();
}


// ========================================
// CHECKOUT AND PAYMENT
// ========================================

r.post("/bookings/:id/checkout", auth,
    wrap(async (req, res) => {

        const method = req.body?.method;

        check(
            ["cash", "online"].includes(method),
            "Choose cash or online"
        );

        const staff = ["owner", "admin"]
            .includes(req.user.role);

        check(
            staff || method === "online",
            "Only staff can confirm cash",
            403
        );

        const bill = await db.transaction(async t => {

            const booking = await Booking.findByPk(
                req.id,
                {
                    transaction: t,
                    lock: true
                }
            );

            check(booking, "Booking not found", 404);

            const room = await Room.findByPk(
                booking.roomId,
                { transaction: t }
            );

            const hotel = await Hotel.findByPk(
                room.hotelId,
                { transaction: t }
            );

            check(
                req.user.role === "admin" ||
                (staff ? hotel.ownerId : booking.userId)
                    === req.user.id,
                "Access denied",
                403
            );

            check(
                booking.status !== "cancelled" &&
                booking.checkOut <= todayInIndia(),
                "Checkout not due",
                409
            );

            const old = await Payment.findByPk(
                booking.id,
                { transaction: t }
            );

            if (old) {

                check(
                    old.method === method,
                    "Reuse original payment method",
                    409
                );

                return old;
            }

            check(
                booking.status === "confirmed",
                "Booking already closed",
                409
            );

            if (method === "online") {

                check(
                    process.env.RAZORPAY_KEY_ID &&
                    process.env.RAZORPAY_KEY_SECRET,
                    "Online payment disabled",
                    503
                );

                check(
                    Number.isSafeInteger(
                        Number(booking.totalAmountPaise)
                    ),
                    "Invalid amount"
                );
            }

            return Payment.create(
                {
                    bookingId: booking.id,
                    amount: booking.totalAmountPaise,
                    method
                },
                {
                    transaction: t
                }
            );
        });

        if (method === "online" && !bill.paidAt) {

            const ref = bill.reference;

            const found = await gateway(
                "/?reference_id=" + ref
            );

            const link =
                found.payment_links?.find(
                    p => p.reference_id === ref
                ) ||
                await gateway("", {
                    reference_id: ref,
                    currency: "INR",
                    amount: Number(bill.amount),
                    description: "StayTrail booking " + req.id,
                    accept_partial: false
                });

            check(
                link.reference_id === ref &&
                link.currency === "INR" &&
                link.amount === Number(bill.amount),
                "Payment mismatch",
                409
            );

            if (link.status !== "paid") {

                check(
                    link.status === "created",
                    "Inspect payment in Razorpay",
                    409
                );

                return res.status(202).json({
                    paid: false,
                    url: link.short_url
                });
            }

            check(
                link.amount_paid === link.amount,
                "Incomplete payment",
                409
            );
        }

        await db.transaction(async t => {

            const booking = await Booking.findByPk(
                req.id,
                {
                    transaction: t,
                    lock: true
                }
            );

            if (booking.status === "completed") {
                return;
            }

            check(
                booking.status === "confirmed",
                "Booking closed",
                409
            );

            await bill.update(
                {
                    paidAt: new Date()
                },
                {
                    transaction: t
                }
            );

            await booking.update(
                {
                    status: "completed"
                },
                {
                    transaction: t
                }
            );
        });

        res.json({
            paid: true,
            bookingId: req.id,
            amountPaise: String(bill.amount)
        });
    })
);


// ========================================
// CUSTOMER REVIEWS
// ========================================

r.post("/bookings/:id/review", ...customer,
    wrap(async (req, res) => {

        const {
            rating,
            comment = ""
        } = req.body || {};

        check(
            Number.isInteger(rating) &&
            rating >= 1 &&
            rating <= 5 &&
            typeof comment === "string" &&
            comment.length <= 500,
            "Invalid review"
        );

        const booking = await Booking.findOne({

            where: {
                id: req.id,
                userId: req.user.id,
                status: "completed"
            },

            include: ["room"]
        });

        check(
            booking,
            "A completed stay is required",
            403
        );

        await Review.create({

            bookingId: booking.id,

            hotelId: booking.room.hotelId,

            rating,

            comment
        });

        res.sendStatus(201);
    })
);


// ========================================
// HOTEL OWNER APPLICATIONS
// ========================================

r.post("/owner-applications", ...customer,
    wrap(async (req, res) => {

        await Application.create({
            userId: req.user.id,
            status: "pending"
        });

        res.sendStatus(201);
    })
);

r.get("/admin/owner-applications", ...admin,
    wrap(async (req, res) => {

        const applications = await Application.findAll({

            where: {
                status: "pending"
            },

            limit: 50
        });

        res.json(applications);
    })
);

r.patch("/admin/owner-applications/:id", ...admin,
    wrap(async (req, res) => {

        const status = req.body?.status;

        check(
            ["approved", "rejected"].includes(status),
            "Invalid status"
        );

        await db.transaction(async t => {

            const user = await User.findByPk(
                req.id,
                {
                    transaction: t,
                    lock: true
                }
            );

            const application = await Application.findByPk(
                req.id,
                {
                    transaction: t,
                    lock: true
                }
            );

            check(
                user?.role === "customer" &&
                application?.status === "pending",
                "No pending application",
                409
            );

            if (status === "approved") {

                const count = await Booking.count({
                    where: {
                        userId: user.id
                    },
                    transaction: t
                });

                check(
                    !count,
                    "Use a dedicated owner account",
                    409
                );

                await user.update(
                    {
                        role: "owner",
                        sessionVersion: user.sessionVersion + 1
                    },
                    {
                        transaction: t
                    }
                );
            }

            await application.update(
                { status },
                { transaction: t }
            );
        });

        res.sendStatus(204);
    })
);


// ========================================
// HOTEL OWNERSHIP VERIFICATION
// ========================================

async function hotelFor(req, t) {

    const hotel = await Hotel.findOne({

        where: {
            id: req.id,
            ownerId: req.user.id,
            isActive: true
        },

        transaction: t,
        lock: true
    });

    check(hotel, "Hotel not found", 404);

    return hotel;
}


// ========================================
// UPDATE HOTEL AND AMENITIES
// ========================================

r.patch("/hotels/:id", ...owner,
    wrap(async (req, res) => {

        const body = req.body || {};

        const changes = {};

        const fields = {
            name: 150,
            address: 255,
            description: 5000,
            city: 100,
            state: 100,
            postalCode: 6
        };

        for (const key of Object.keys(fields)) {

            if (!(key in body)) continue;

            check(
                typeof body[key] === "string" &&
                body[key].trim() &&
                body[key].length <= fields[key],
                "Invalid " + key
            );

            changes[key] = body[key].trim();
        }

        check(
            Object.keys(changes).length || body.amenities,
            "No editable fields"
        );

        await db.transaction(async t => {

            const hotel = await hotelFor(req, t);

            if (body.amenities !== undefined) {

                check(
                    Array.isArray(body.amenities) &&
                    body.amenities.length <= 30 &&
                    body.amenities.every(
                        a => typeof a === "string" &&
                        a.trim() &&
                        a.length <= 50
                    ),
                    "Invalid amenities"
                );

                await Info.upsert(
                    {
                        hotelId: req.id,
                        amenities: [...new Set(body.amenities)]
                    },
                    {
                        transaction: t
                    }
                );
            }

            if (Object.keys(changes).length) {

                await hotel.update(
                    {
                        ...changes,
                        status: "pending"
                    },
                    {
                        transaction: t
                    }
                );
            }
        });

        res.json({
            success: true
        });
    })
);


// ========================================
// DEACTIVATE HOTEL
// ========================================

r.delete("/hotels/:id", ...owner,
    wrap(async (req, res) => {

        await db.transaction(async t => {

            const hotel = await hotelFor(req, t);

            const rooms = await Room.findAll({

                where: {
                    hotelId: req.id
                },

                transaction: t,

                lock: true
            });

            const active = await Booking.count({

                where: {
                    roomId: rooms.map(room => room.id),
                    status: "confirmed"
                },

                transaction: t
            });

            check(
                !active,
                "Resolve confirmed bookings first",
                409
            );

            await hotel.update(
                {
                    isActive: false
                },
                {
                    transaction: t
                }
            );
        });

        res.sendStatus(204);
    })
);


// ========================================
// HOTEL IMAGE UPLOADS
// ========================================

r.post(
    "/hotels/:id/photos",
    ...owner,
    upload.single("photo"),

    wrap(async (req, res) => {

        check(req.file, "Provide a photo");

        const source = sharp(req.file.buffer, {
            limitInputPixels: 12000000
        });

        const meta = await source.metadata()
            .catch(() => null);

        check(
            ["jpeg", "png", "webp"].includes(meta?.format),
            "Use JPG, PNG or WebP"
        );

        const image = await source
            .rotate()
            .resize(1100, 850, {
                fit: "inside",
                withoutEnlargement: true
            })
            .jpeg({ quality: 80 })
            .toBuffer()
            .catch(() => null);

        check(
            image && image.length <= 1000000,
            "Image too large or invalid"
        );

        const photo = await db.transaction(async t => {

            await hotelFor(req, t);

            const count = await Photo.count({
                where: {
                    hotelId: req.id
                },
                transaction: t
            });

            check(count < 6, "Maximum 6 photos", 409);

            return Photo.create(
                {
                    hotelId: req.id,
                    image
                },
                {
                    transaction: t
                }
            );
        });

        res.status(201).json({
            id: photo.id
        });
    })
);


r.delete("/hotels/:id/photos/:photoId", ...owner,
    wrap(async (req, res) => {

        await db.transaction(async t => {

            await hotelFor(req, t);

            check(
                /^[1-9]\d*$/.test(req.params.photoId),
                "Invalid photo ID"
            );

            await Photo.destroy({

                where: {
                    id: req.params.photoId,
                    hotelId: req.id
                },

                transaction: t
            });
        });

        res.sendStatus(204);
    })
);


// ========================================
// PUBLIC HOTEL INFORMATION
// ========================================

const visible = {
    status: "approved",
    isActive: true
};


r.get("/photos/:id", wrap(async (req, res) => {

    const photo = await Photo.findByPk(req.id);

    check(
        photo && await Hotel.count({
            where: {
                id: photo.hotelId,
                ...visible
            }
        }),
        "Not found",
        404
    );

    res.set(
        "Cross-Origin-Resource-Policy",
        "cross-origin"
    );

    res.type("jpeg").send(photo.image);
}));


r.get("/hotels/:id/extras", wrap(async (req, res) => {

    check(
        await Hotel.count({
            where: {
                id: req.id,
                ...visible
            }
        }),
        "Not found",
        404
    );

    const where = {
        hotelId: req.id
    };

    const info = await Info.findByPk(req.id);

    const photos = await Photo.findAll({
        where,
        attributes: ["id"]
    });

    const reviews = await Review.findAll({

        where,

        attributes: [
            "rating",
            "comment",
            "createdAt"
        ],

        order: [["createdAt", "DESC"]],

        limit: 20
    });

    const rating = await Review.aggregate(
        "rating",
        "AVG",
        {
            where,
            dataType: D.DOUBLE
        }
    );

    res.json({

        amenities: info?.amenities || [],

        photos,

        reviews,

        rating: rating == null
            ? null
            : Number(rating)
    });
}));


// ========================================
// ADMIN DASHBOARD STATISTICS
// ========================================

r.get("/admin/stats", ...admin,
    wrap(async (req, res) => {

        const [
            users,
            hotels,
            bookings,
            completed
        ] = await Promise.all([

            User.count(),

            Hotel.count({
                where: visible
            }),

            Booking.count(),

            Booking.count({
                where: {
                    status: "completed"
                }
            })
        ]);

        res.json({
            users,
            hotels,
            bookings,
            completed
        });
    })
);


// ========================================
// UPLOAD ERROR HANDLING
// ========================================

r.use((err, req, res, next) => {

    next(
        err.name === "MulterError"
            ? new AppError(
                "One image, up to 2 MB",
                400
            )
            : err
    );
});


module.exports = r;