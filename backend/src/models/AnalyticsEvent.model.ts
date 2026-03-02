import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsEventAttributes {
  id?: number;
  session_id: string;
  event_type: string;
  event_category?: string;
  event_action?: string;
  event_label?: string;
  event_value?: number;
  page_url?: string;
  page_title?: string;
  timestamp?: Date;
  metadata?: object;
}

export class AnalyticsEvent extends Model<AnalyticsEventAttributes> implements AnalyticsEventAttributes {
  public id!: number;
  public session_id!: string;
  public event_type!: string;
  public event_category?: string;
  public event_action?: string;
  public event_label?: string;
  public event_value?: number;
  public page_url?: string;
  public page_title?: string;
  public timestamp!: Date;
  public metadata?: object;
}

AnalyticsEvent.init(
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
    event_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    event_category: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    event_action: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    event_label: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    event_value: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    page_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    page_title: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'ANALYTICS_EVENTS',
    timestamps: false,
    indexes: [
      { fields: ['session_id'] },
      { fields: ['event_type'] },
      { fields: ['timestamp'] },
      { fields: ['event_category'] },
      { fields: ['event_type', 'event_category', 'timestamp'] },
    ],
  }
);

export default AnalyticsEvent;
