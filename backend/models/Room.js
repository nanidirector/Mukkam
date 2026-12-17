const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Room = sequelize.define(
    "Room",
    {
        id: {
            type: DataTypes.INTEGER.UNSIGNED,
            autoIncrement: true,
            primaryKey: true
        },

        hotelId: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            field: "hotel_id"
        },

        name: {
            type: DataTypes.STRING(100),
            allowNull: false,
            validate: {
                notEmpty: true,
                len: [2, 100]
            }
        },

        description: {
            type: DataTypes.TEXT,
            allowNull: true
        },

        pricePerNightPaise: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1
            }
        },

        totalRooms: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1
            }
        },

        maxGuests: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1
            }
        },

        bedType: {
            type: DataTypes.ENUM(
                "single",
                "double",
                "queen",
                "king",
                "twin"
            ),
            allowNull: false
        },

        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true
        }
    },
    {
        tableName: "rooms",
        timestamps: true,
        underscored: true,

        indexes: [
            {
                unique: true,
                fields: ["hotel_id", "name"]
            }
        ]
    }
);

module.exports = Room;