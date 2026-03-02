import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsBannerImpressionAttributes {
  id?: number;
  session_id: string;
  banner_id: number;
  client_id: number;
  position?: string;
  page_url?: string;
  timestamp?: Date;
  viewport_visible?: boolean;
  time_visible_ms?: number;
}

export class AnalyticsBannerImpression
  extends Model<AnalyticsBannerImpressionAttributes>
  implements AnalyticsBannerImpressionAttributes
{
  public id!: number;
  public session_id!: string;
  public banner_id!: number;
  public client_id!: number;
  public position?: string;
  public page_url?: string;
  public timestamp!: Date;
  public viewport_visible?: boolean;
  public time_visible_ms?: number;
}

AnalyticsBannerImpression.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
    },
    session_id: {
      type: DataTypes.STRING(64),
      allowNull: false,
      references: {
        model: 'ANALYTICS_SESSIONS',
        key: 'session_id',
      },
      onDelete: 'CASCADE',
    },
    banner_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    client_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    position: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    page_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    viewport_visible: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    time_visible_ms: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    tableName: 'ANALYTICS_BANNER_IMPRESSIONS',
    timestamps: false,
    indexes: [
      { fields: ['banner_id'] },
      { fields: ['client_id'] },
      { fields: ['session_id'] },
      { fields: ['timestamp'] },
      { fields: ['client_id', 'timestamp'] },
    ],
  }
);

export default AnalyticsBannerImpression;
