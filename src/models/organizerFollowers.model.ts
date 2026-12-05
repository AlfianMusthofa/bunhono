import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";

export class OrganizerFollower extends Model {
  declare id: number;
  declare userId: number;
  declare organizerId: number;
  declare createdAt: Date;
}

OrganizerFollower.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    organizerId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "organizers", key: "id" },
      onDelete: "CASCADE",
    },
  },
  {
    sequelize,
    tableName: "organizer_followers",
    timestamps: true,
    updatedAt: false,
    indexes: [
      {
        name: "organizer_followers_unique",
        unique: true,
        fields: ["userId", "organizerId"],
      },
      { name: "organizer_followers_organizer_idx", fields: ["organizerId"] },
    ],
  },
);
