import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsCompanyViewAttributes {
  id?: number;
  session_id: string;
  client_id: number;
  source?: string;
  source_page?: string;
  timestamp?: Date;
}

export class AnalyticsCompanyView
  extends Model<AnalyticsCompanyViewAttributes>
  implements AnalyticsCompanyViewAttributes
{
  public id!: number;
  public session_id!: string;
  public client_id!: number;
  public source?: string;
  public source_page?: string;
  public timestamp!: Date;
}

AnalyticsCompanyView.init(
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
    client_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    source: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'directo',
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
    tableName: 'ANALYTICS_COMPANY_VIEWS',
    timestamps: false,
    indexes: [
      { fields: ['client_id'] },
      { fields: ['session_id'] },
      { fields: ['timestamp'] },
      { fields: ['client_id', 'timestamp'] },
      { fields: ['client_id', 'source'] },
    ],
  }
);

export default AnalyticsCompanyView;
