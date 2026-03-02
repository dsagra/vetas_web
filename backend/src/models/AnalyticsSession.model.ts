import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsSessionAttributes {
  session_id: string;
  user_id?: number;
  ip_address: string;
  user_agent?: string;
  referrer?: string;
  landing_page?: string;
  language?: string;
  country_code?: string;
  device_type?: 'desktop' | 'mobile' | 'tablet' | 'bot';
  browser?: string;
  os?: string;
  session_start: Date;
  session_end?: Date;
  page_views?: number;
  total_events?: number;
  is_bot?: boolean;
}

export class AnalyticsSession extends Model<AnalyticsSessionAttributes> implements AnalyticsSessionAttributes {
  public session_id!: string;
  public user_id?: number;
  public ip_address!: string;
  public user_agent?: string;
  public referrer?: string;
  public landing_page?: string;
  public language?: string;
  public country_code?: string;
  public device_type?: 'desktop' | 'mobile' | 'tablet' | 'bot';
  public browser?: string;
  public os?: string;
  public session_start!: Date;
  public session_end?: Date;
  public page_views?: number;
  public total_events?: number;
  public is_bot?: boolean;
}

AnalyticsSession.init(
  {
    session_id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.STRING(45),
      allowNull: false,
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    referrer: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    landing_page: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    language: {
      type: DataTypes.STRING(10),
      defaultValue: 'es',
    },
    country_code: {
      type: DataTypes.STRING(2),
      allowNull: true,
    },
    device_type: {
      type: DataTypes.ENUM('desktop', 'mobile', 'tablet', 'bot'),
      defaultValue: 'desktop',
    },
    browser: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    os: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    session_start: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    session_end: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    page_views: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    total_events: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    is_bot: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: 'ANALYTICS_SESSIONS',
    timestamps: false,
    indexes: [
      { fields: ['session_start'] },
      { fields: ['ip_address'] },
      { fields: ['user_id'] },
      { fields: ['is_bot'] },
      { fields: ['language'] },
    ],
  }
);

export default AnalyticsSession;
