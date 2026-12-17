"use strict";

module.exports = {
    async up(queryInterface, Sequelize) {

        await queryInterface.createTable("bookings", {

            id: {
                type: Sequelize.INTEGER.UNSIGNED,
                autoIncrement: true,
                primaryKey: true,
                allowNull: false
            },

            user_id: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false,

                references: {
                    model: "users",
                    key: "id"
                },

                onDelete: "RESTRICT",
                onUpdate: "CASCADE"
            },

            room_id: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false,

                references: {
                    model: "rooms",
                    key: "id"
                },

                onDelete: "RESTRICT",
                onUpdate: "CASCADE"
            },

            check_in: {
                type: Sequelize.DATEONLY,
                allowNull: false
            },

            check_out: {
                type: Sequelize.DATEONLY,
                allowNull: false
            },

            rooms_booked: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false
            },

            guests: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false
            },

            price_per_night_paise: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false
            },

            total_amount_paise: {
                type: Sequelize.BIGINT.UNSIGNED,
                allowNull: false
            },

            status: {
                type: Sequelize.ENUM(
                    "confirmed",
                    "cancelled",
                    "completed"
                ),
                allowNull: false,
                defaultValue: "confirmed"
            },

            idempotency_key: {
                type: Sequelize.STRING(36),
                allowNull: false
            },

            cancelled_at: {
                type: Sequelize.DATE,
                allowNull: true
            },

            created_at: {
                type: Sequelize.DATE,
                allowNull: false
            },

            updated_at: {
                type: Sequelize.DATE,
                allowNull: false
            }
        });

        // Index for availability searches

        await queryInterface.addIndex(
            "bookings",
            [
                "room_id",
                "status",
                "check_in",
                "check_out"
            ],
            {
                name: "bookings_availability_idx"
            }
        );

        // Prevent duplicate booking requests

        await queryInterface.addIndex(
            "bookings",
            ["user_id", "idempotency_key"],
            {
                unique: true,
                name: "bookings_user_idempotency_unique"
            }
        );
    },

    async down(queryInterface) {
        await queryInterface.dropTable("bookings");
    }
};