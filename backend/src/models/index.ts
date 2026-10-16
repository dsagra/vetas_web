// Exportar todos los modelos desde aquí
export { default as Empresa } from './Empresa.model';

// Analytics Models
export { default as AnalyticsSession } from './AnalyticsSession.model';
export { default as AnalyticsEvent } from './AnalyticsEvent.model';
export { default as AnalyticsBannerImpression } from './AnalyticsBannerImpression.model';
export { default as AnalyticsBannerClick } from './AnalyticsBannerClick.model';
export { default as AnalyticsNewsView } from './AnalyticsNewsView.model';
export { default as AnalyticsNewsClick } from './AnalyticsNewsClick.model';
export { default as AnalyticsClientAction } from './AnalyticsClientAction.model';
export { default as AnalyticsCompanyView } from './AnalyticsCompanyView.model';

// Aquí se pueden agregar relaciones entre modelos
// Por ejemplo:
// Empresa.hasMany(Producto);
// Producto.belongsTo(Empresa);
