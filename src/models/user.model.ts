import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import type { FaceCredential } from "./faceCredential.model";
import type { Organizers } from "./organizers.model";

export class User extends Model {
  declare id: number;
  declare name: string;
  declare email: string;
  declare password: string;
  declare image: string | null;
  declare role: "user" | "admin" | "organizer";
  declare total_points: number;
  declare Events?: Event;
  declare faceCredential?: FaceCredential;
  declare organizerProfile?: Organizers;
  toJSON() {
    const values = { ...this.get() } as Record<string, unknown>;
    delete values.password;
    return values;
  }
}

User.init(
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
    email: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM("user", "admin", "organizer"),
      allowNull: false,
      defaultValue: "user",
    },
    image: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    total_points: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    tableName: "users",
    timestamps: true,
  },
);
