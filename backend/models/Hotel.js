const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Hotel = sequelize.define(
    "Hotel",
    {
        id: {
            type: DataTypes.INTEGER.UNSIGNED,
            autoIncrement: true,
            primaryKey: true
        },

        ownerId: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            field: "owner_id"
        },

        name: {
            type: DataTypes.STRING(150),
            allowNull: false,
            validate: {
                notEmpty: true,
                len: [3, 150]
            }
        },

        description: {
            type: DataTypes.TEXT,
            allowNull: false,
            validate: {
                notEmpty: true
            }
        },

        address: {
            type: DataTypes.STRING(255),
            allowNull: false
        },

        city: {
            type: DataTypes.STRING(100),
            allowNull: false
        },

        state: {
            type: DataTypes.STRING(100),
            allowNull: false
        },

        postalCode: {
            type: DataTypes.STRING(10),
            allowNull: false,
            validate: {
                is: /^[1-9][0-9]{5}$/
            }
        },

        status: {
            type: DataTypes.ENUM(
                "pending",
                "approved",
                "rejected"
            ),
            allowNull: false,
            defaultValue: "pending"
        },

        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true
        }
    },
    {
        tableName: "hotels",
        timestamps: true,
        underscored: true
    }
);

module.exports = Hotel;