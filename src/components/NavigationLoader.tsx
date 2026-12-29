import React from 'react';
import PublicRouteLoader from './PublicRouteLoader';

/** Public route transition. Academy routes use PortalRouteLoader instead. */
const NavigationLoader: React.FC = () => <PublicRouteLoader />;

export default NavigationLoader;
