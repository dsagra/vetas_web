import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsBannerClickAttributes {
  id?: number;
  session_id: string;
  banner_id: number;
  client_id: number;
  impression_id?: number;
  click_type?: 'internal' | 'external';
  destination_url?: string;
  page_url?: string;
  timestamp?: Date;
}

export class AnalyticsBannerClick
  extends Model<AnalyticsBannerClickAttributes>
  implements AnalyticsBannerClickAttributes
{
  public id!: number;
  public session_id!: string;
  public banner_id!: number;
  public client_id!: number;
  public impression_id?: number;
  public click_type?: 'internal' | 'external';
  public destination_url?: string;
  public page_url?: string;
  public timestamp!: Date;
}

AnalyticsBannerClick.init(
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
    impression_id: {
      type: DataTypes.BIGINT,
      allowNull: true,
      references: {
        model: 'ANALYTICS_BANNER_IMPRESSIONS',
        key: 'id',
      },
      onDelete: 'SET NULL',
    },
    click_type: {
      type: DataTypes.ENUM('internal', 'external'),
      defaultValue: 'internal',
    },
    destination_url: {
      type: DataTypes.STRING(500),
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
  },
  {
    sequelize,
    tableName: 'ANALYTICS_BANNER_CLICKS',
    timestamps: false,
    indexes: [
      { fields: ['banner_id'] },
      { fields: ['client_id'] },
      { fields: ['session_id'] },
      { fields: ['timestamp'] },
      { fields: ['impression_id'] },
      { fields: ['client_id', 'timestamp'] },
    ],
  }
);

export default AnalyticsBannerClick;
