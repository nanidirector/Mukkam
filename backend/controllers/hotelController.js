const hotels = require("../services/hotelService");

const wrap = require("../utils/asyncHandler");


// Create hotel

exports.create = wrap(async (req, res) => {

    const hotel = await hotels.create(
        req.user.id,
        req.body
    );

    res.status(201).json({

        success: true,

        hotel
    });
});


// Reusable listing controller

function listing(getFilters) {

    return wrap(async (req, res) => {

        const result = await hotels.list(
            getFilters(req),
            req.query
        );

        res.status(200).json({

            success: true,

            ...result
        });
    });
}


// Public hotel search

exports.search = listing(
    () => hotels.published
);


// Retrieve hotels belonging to logged-in owner

exports.mine = listing(req => ({

    ownerId: req.user.id
}));


// Retrieve hotels awaiting admin approval

exports.pending = listing(() => ({

    status: "pending",

    isActive: true
}));


// Retrieve individual hotel

exports.details = wrap(async (req, res) => {

    const hotel = await hotels.details(
        req.params.id
    );

    res.status(200).json({

        success: true,

        hotel
    });
});


// Approve or reject hotel

exports.review = wrap(async (req, res) => {

    const hotel = await hotels.review(

        req.params.id,

        req.body?.status
    );

    res.status(200).json({

        success: true,

        hotel
    });
});