import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database';

export interface AnalyticsClientActionAttributes {
  id?: number;
  session_id: string;
  client_id: number;
  action_type:
    | 'website'
    | 'facebook'
    | 'instagram'
    | 'linkedin'
    | 'twitter'
    | 'youtube'
    | 'email'
    | 'phone'
    | 'whatsapp'
    | 'other';
  destination_url?: string;
  source_page?: string;
  timestamp?: Date;
}

export class AnalyticsClientAction
  extends Model<AnalyticsClientActionAttributes>
  implements AnalyticsClientActionAttributes
{
  public id!: number;
  public session_id!: string;
  public client_id!: number;
  public action_type!:
    | 'website'
    | 'facebook'
    | 'instagram'
    | 'linkedin'
    | 'twitter'
    | 'youtube'
    | 'email'
    | 'phone'
    | 'whatsapp'
    | 'other';
  public destination_url?: string;
  public source_page?: string;
  public timestamp!: Date;
}

AnalyticsClientAction.init(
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
    action_type: {
      type: DataTypes.ENUM(
        'website',
        'facebook',
        'instagram',
        'linkedin',
        'twitter',
        'youtube',
        'email',
        'phone',
        'whatsapp',
        'other'
      ),
      allowNull: false,
    },
    destination_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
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
    tableName: 'ANALYTICS_CLIENT_ACTIONS',
    timestamps: false,
    indexes: [
      { fields: ['client_id'] },
      { fields: ['session_id'] },
      { fields: ['action_type'] },
      { fields: ['timestamp'] },
      { fields: ['client_id', 'timestamp'] },
      { fields: ['client_id', 'action_type', 'timestamp'] },
    ],
  }
);

export default AnalyticsClientAction;
