import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import type { User } from "./user.model";
import type { Event } from "./event.model";

export class Payment extends Model {
  declare id: number;

  declare userId: number;
  declare user?: User;

  declare eventId: number;
  declare event?: Event;

  declare amount: number;
  declare currency: string;

  declare externalId: string | null;
  declare paymentUrl: string | null;

  declare status: "PENDING" | "PAID" | "FAILED" | "EXPIRED";

  declare paymentMethod: string | null;
  declare expiresAt: Date | null;
  declare paidAt: Date | null;
}

Payment.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
    },

    eventId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "events",
        key: "id",
      },
    },

    amount: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },

    currency: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "IDR",
    },

    externalId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    paymentUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    status: {
      type: DataTypes.ENUM("PENDING", "PAID", "FAILED", "EXPIRED"),
      allowNull: false,
      defaultValue: "PENDING",
    },

    paymentMethod: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    paidAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: "payments",
    timestamps: true,

    indexes: [
      {
        name: "payments_external_id_unique",
        unique: true,
        fields: ["externalId"],
      },
      {
        fields: ["userId", "eventId"],
      },
      {
        fields: ["status"],
      },
    ],
  },
);
