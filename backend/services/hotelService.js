const {
    Op,
    fn,
    col,
    where
} = require("sequelize");

const { Hotel } = require("../models");

const AppError = require("../utils/AppError");


// Publicly visible hotels

const published = {
    status: "approved",
    isActive: true
};


// Validate text fields

function text(value, field, max) {

    if (
        typeof value !== "string" ||
        !value.trim() ||
        value.trim().length > max
    ) {

        throw new AppError(
            "Invalid " + field,
            400
        );
    }

    return value.trim();
}


// Validate positive numeric parameters

function positive(value, max) {

    if (
        typeof value !== "string" ||
        !/^[1-9]\d*$/.test(value) ||
        Number(value) > max
    ) {

        throw new AppError(
            "Invalid ID or page",
            400
        );
    }

    return Number(value);
}


// Create a hotel

async function create(ownerId, body = {}) {

    return Hotel.create({

        ownerId,

        name: text(body.name, "name", 150),

        description: text(
            body.description,
            "description",
            5000
        ),

        address: text(
            body.address,
            "address",
            255
        ),

        city: text(body.city, "city", 100),

        state: text(body.state, "state", 100),

        postalCode: text(
            body.postalCode,
            "postal code",
            6
        ),

        status: "pending"
    });
}


// Search, filter and paginate hotels

async function list(filters, query) {

    const page = positive(
        query.page ?? "1",
        10000
    );

    const limit = 10;

    const conditions = {
        ...filters
    };

    // Filter hotels by city

    if (query.city !== undefined) {

        conditions.city = text(
            query.city,
            "city",
            100
        );
    }

    // Search hotels by name

    if (query.q !== undefined) {

        const term = text(
            query.q,
            "search",
            100
        );

        conditions[Op.and] = where(
            fn("LOCATE", term, col("name")),
            {
                [Op.gt]: 0
            }
        );
    }

    const { count, rows } = await Hotel.findAndCountAll({

        where: conditions,

        attributes: [
            "id",
            "name",
            "city",
            "state",
            "status"
        ],

        order: [
            ["id", "DESC"]
        ],

        limit,

        offset: (page - 1) * limit
    });

    return {

        hotels: rows,

        page,

        total: count,

        pages: Math.ceil(count / limit)
    };
}


// Retrieve individual hotel details

async function details(value) {

    const id = positive(value, 4294967295);

    const hotel = await Hotel.findOne({

        where: {
            id,
            ...published
        },

        attributes: [
            "id",
            "name",
            "description",
            "address",
            "city",
            "state",
            "postalCode"
        ]
    });

    if (!hotel) {

        throw new AppError(
            "Hotel not found",
            404
        );
    }

    return hotel;
}


// Admin approves or rejects a hotel

async function review(value, status) {

    const id = positive(value, 4294967295);

    if (!["approved", "rejected"].includes(status)) {

        throw new AppError(
            "Use approved or rejected",
            400
        );
    }

    const [changed] = await Hotel.update(

        {
            status
        },

        {
            where: {
                id,
                status: "pending",
                isActive: true
            }
        }
    );

    if (!changed) {

        throw new AppError(
            "Hotel is not awaiting review",
            409
        );
    }

    return {
        id,
        status
    };
}


module.exports = {
    create,
    list,
    details,
    review,
    published
};