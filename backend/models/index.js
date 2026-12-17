const sequelize = require("../config/db");

const User = require("./User");
const Hotel = require("./Hotel");
const Room = require("./Room");
const Booking = require("./Booking");

// User and Hotel associations

User.hasMany(Hotel, {
    foreignKey: "ownerId",
    as: "hotels",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});

Hotel.belongsTo(User, {
    foreignKey: "ownerId",
    as: "owner",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});

// Hotel and Room associations

Hotel.hasMany(Room, {
    foreignKey: "hotelId",
    as: "rooms",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});

Room.belongsTo(Hotel, {
    foreignKey: "hotelId",
    as: "hotel",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});
// User and Booking associations

User.hasMany(Booking, {
    foreignKey: "userId",
    as: "bookings",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});

Booking.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});

// Room and Booking associations

Room.hasMany(Booking, {
    foreignKey: "roomId",
    as: "bookings",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});

Booking.belongsTo(Room, {
    foreignKey: "roomId",
    as: "room",
    onDelete: "RESTRICT",
    onUpdate: "CASCADE"
});

module.exports = {
    sequelize,
    User,
    Hotel,
    Room,
    Booking
};