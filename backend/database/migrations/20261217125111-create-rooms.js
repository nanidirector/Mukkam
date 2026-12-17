"use strict";

module.exports = {
    async up(queryInterface, Sequelize) {

        await queryInterface.createTable("rooms", {

            id: {
                type: Sequelize.INTEGER.UNSIGNED,
                primaryKey: true,
                autoIncrement: true,
                allowNull: false
            },

            hotel_id: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false,

                references: {
                    model: "hotels",
                    key: "id"
                },

                onDelete: "RESTRICT",
                onUpdate: "CASCADE"
            },

            name: {
                type: Sequelize.STRING(100),
                allowNull: false
            },

            description: {
                type: Sequelize.TEXT,
                allowNull: true
            },

            price_per_night_paise: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false
            },

            total_rooms: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false
            },

            max_guests: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false
            },

            bed_type: {
                type: Sequelize.ENUM(
                    "single",
                    "double",
                    "queen",
                    "king",
                    "twin"
                ),
                allowNull: false
            },

            is_active: {
                type: Sequelize.BOOLEAN,
                allowNull: false,
                defaultValue: true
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

        // Prevent duplicate room categories
        await queryInterface.addIndex(
            "rooms",
            ["hotel_id", "name"],
            {
                unique: true,
                name: "rooms_hotel_name_unique"
            }
        );
    },

    async down(queryInterface) {
        await queryInterface.dropTable("rooms");
    }
};