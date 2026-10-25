import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import type { User } from "./user.model";

export class FaceCredential extends Model {
  declare id: number;
  declare userId: number;
  declare embedding: number[];
  declare embeddingModel: string;
  declare embeddingVersion: string;
  declare isActive: boolean;
  declare consentAt: Date;
  declare lastVerifiedAt: Date | null;
  declare user?: User;
}

FaceCredential.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "CASCADE",
    },
    embedding: {
      type: DataTypes.JSON,
      allowNull: false,
    },
    embeddingModel: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    embeddingVersion: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    consentAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    lastVerifiedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: "face_credentials",
    timestamps: true,
  },
);
