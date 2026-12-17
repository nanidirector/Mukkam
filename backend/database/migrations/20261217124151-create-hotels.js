"use strict";

module.exports = {
    async up(queryInterface, Sequelize) {

        await queryInterface.createTable("hotels", {

            id: {
                type: Sequelize.INTEGER.UNSIGNED,
                primaryKey: true,
                autoIncrement: true,
                allowNull: false
            },

            owner_id: {
                type: Sequelize.INTEGER.UNSIGNED,
                allowNull: false,

                references: {
                    model: "users",
                    key: "id"
                },

                onDelete: "RESTRICT",
                onUpdate: "CASCADE"
            },

            name: {
                type: Sequelize.STRING(150),
                allowNull: false
            },

            description: {
                type: Sequelize.TEXT,
                allowNull: false
            },

            address: {
                type: Sequelize.STRING(255),
                allowNull: false
            },

            city: {
                type: Sequelize.STRING(100),
                allowNull: false
            },

            state: {
                type: Sequelize.STRING(100),
                allowNull: false
            },

            postal_code: {
                type: Sequelize.STRING(10),
                allowNull: false
            },

            status: {
                type: Sequelize.ENUM(
                    "pending",
                    "approved",
                    "rejected"
                ),
                allowNull: false,
                defaultValue: "pending"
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

        // Composite index for hotel searches
        await queryInterface.addIndex(
            "hotels",
            ["city", "status", "is_active"],
            {
                name: "hotels_city_status_active_idx"
            }
        );
    },

    async down(queryInterface) {
        await queryInterface.dropTable("hotels");
    }
};