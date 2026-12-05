import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import type { User } from "./user.model";
import type { Mentor } from "./mentor.model";

export class Organizers extends Model {
  declare id: number;
  declare name: string;
  declare about: string;
  declare slug: string;
  declare image: string;
  declare description: string;
  declare email: string;
  declare phone: string;
  declare website: string;
  declare location: string;
  declare instagram?: string;
  declare facebook?: string;
  declare youtube?: string;
  declare followers: number;
  declare status: string;
  declare ownerUserId: number | null;
  declare owner?: User;
  declare mentors?: Mentor[];
}

Organizers.init(
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    about: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    slug: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    image: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    description: {
      type: DataTypes.STRING,
    },
    email: {
      type: DataTypes.STRING,
    },
    phone: {
      type: DataTypes.STRING,
    },
    website: {
      type: DataTypes.STRING,
    },
    location: {
      type: DataTypes.STRING,
    },
    instagram: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    facebook: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    youtube: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    followers: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.STRING,
    },
    ownerUserId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "RESTRICT",
    },
  },
  {
    sequelize,
    tableName: "organizers",
    timestamps: true,
    indexes: [
      {
        name: "organizers_owner_user_id_unique",
        unique: true,
        fields: ["ownerUserId"],
      },
    ],
  },
);
