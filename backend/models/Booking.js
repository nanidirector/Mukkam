const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Booking = sequelize.define(
    "Booking",
    {
        id: {
            type: DataTypes.INTEGER.UNSIGNED,
            autoIncrement: true,
            primaryKey: true
        },

        userId: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false
        },

        roomId: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false
        },

        checkIn: {
            type: DataTypes.DATEONLY,
            allowNull: false
        },

        checkOut: {
            type: DataTypes.DATEONLY,
            allowNull: false
        },

        roomsBooked: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1
            }
        },

        guests: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1
            }
        },

        pricePerNightPaise: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1
            }
        },

        totalAmountPaise: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1
            }
        },

        status: {
            type: DataTypes.ENUM(
                "confirmed",
                "cancelled",
                "completed"
            ),
            allowNull: false,
            defaultValue: "confirmed"
        },

        idempotencyKey: {
            type: DataTypes.STRING(36),
            allowNull: false,
            validate: {
                isUUID: 4
            }
        },

        cancelledAt: {
            type: DataTypes.DATE,
            allowNull: true
        }
    },
    {
        tableName: "bookings",
        timestamps: true,
        underscored: true,

        validate: {
            validBookingDates() {
                if (
                    this.checkIn &&
                    this.checkOut &&
                    this.checkOut <= this.checkIn
                ) {
                    throw new Error(
                        "Check-out must be after check-in"
                    );
                }
            }
        },

        indexes: [
            {
                fields: [
                    "room_id",
                    "status",
                    "check_in",
                    "check_out"
                ]
            },
            {
                unique: true,
                fields: ["user_id", "idempotency_key"]
            }
        ]
    }
);

module.exports = Booking;