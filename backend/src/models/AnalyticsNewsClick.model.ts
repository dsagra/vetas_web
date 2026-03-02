import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsNewsClickAttributes {
  id?: number;
  session_id: string;
  news_id: number;
  click_type?: 'title' | 'image' | 'read_more' | 'share';
  source_page?: string;
  timestamp?: Date;
}

export class AnalyticsNewsClick
  extends Model<AnalyticsNewsClickAttributes>
  implements AnalyticsNewsClickAttributes
{
  public id!: number;
  public session_id!: string;
  public news_id!: number;
  public click_type?: 'title' | 'image' | 'read_more' | 'share';
  public source_page?: string;
  public timestamp!: Date;
}

AnalyticsNewsClick.init(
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
    click_type: {
      type: DataTypes.ENUM('title', 'image', 'read_more', 'share'),
      defaultValue: 'title',
    },
    source_page: {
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
    tableName: 'ANALYTICS_NEWS_CLICKS',
    timestamps: false,
    indexes: [
      { fields: ['news_id'] },
      { fields: ['session_id'] },
      { fields: ['timestamp'] },
      { fields: ['click_type'] },
      { fields: ['news_id', 'timestamp'] },
    ],
  }
);

export default AnalyticsNewsClick;
