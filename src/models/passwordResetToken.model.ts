import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";

export class PasswordResetToken extends Model {
  declare id: number;
  declare userId: number;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare usedAt: Date | null;
}

PasswordResetToken.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    tokenHash: { type: DataTypes.STRING(64), allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    usedAt: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    tableName: "password_reset_tokens",
    timestamps: true,
    updatedAt: false,
    indexes: [
      { unique: true, name: "prt_token_hash_unique", fields: ["tokenHash"] },
      { name: "prt_user_id_idx", fields: ["userId"] },
      { name: "prt_expires_at_idx", fields: ["expiresAt"] },
    ],
  },
);
