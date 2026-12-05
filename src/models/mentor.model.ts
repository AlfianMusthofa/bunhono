import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import type { Organizers } from "./organizers.model";

export class Mentor extends Model {
  declare id: number;
  declare name: string;
  declare position: string;
  declare bio: string;
  declare image: string;
  declare organizer?: Organizers;
}

Mentor.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    position: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    bio: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    image: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    organizerId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "organizers", key: "id" },
      onDelete: "CASCADE",
    },
  },
  {
    tableName: "mentors",
    sequelize,
    timestamps: true,
  },
);
