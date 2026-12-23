import React from 'react';
import { getMapViewportRegistryEntry } from './mapViewportRegistry';
import type { SharedMapViewportProps } from './mapViewportTypes';

export type MapViewportProps = SharedMapViewportProps;

const MapViewport: React.FC<MapViewportProps> = (props) => {
    const entry = getMapViewportRegistryEntry(props.engineId ?? 'maplibre-3d');
    const Component = entry.Component;

    return <Component key={props.engineId ?? 'maplibre-3d'} {...props} />;
};

export default MapViewport;
