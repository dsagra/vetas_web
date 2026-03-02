import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsNewsViewAttributes {
  id?: number;
  session_id: string;
  news_id: number;
  page_url?: string;
  timestamp?: Date;
  time_on_page_ms?: number;
  scroll_depth?: number;
  read_completion?: number;
}

export class AnalyticsNewsView
  extends Model<AnalyticsNewsViewAttributes>
  implements AnalyticsNewsViewAttributes
{
  public id!: number;
  public session_id!: string;
  public news_id!: number;
  public page_url?: string;
  public timestamp!: Date;
  public time_on_page_ms?: number;
  public scroll_depth?: number;
  public read_completion?: number;
}

AnalyticsNewsView.init(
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
    news_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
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
    time_on_page_ms: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    scroll_depth: {
      type: DataTypes.TINYINT,
      defaultValue: 0,
    },
    read_completion: {
      type: DataTypes.TINYINT,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    tableName: 'ANALYTICS_NEWS_VIEWS',
    timestamps: false,
    indexes: [
      { fields: ['news_id'] },
      { fields: ['session_id'] },
      { fields: ['timestamp'] },
      { fields: ['news_id', 'timestamp'] },
    ],
  }
);

export default AnalyticsNewsView;
