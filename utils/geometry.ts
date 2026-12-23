import { Position } from '../types';
import {
    haversineDistance,
    metersToLatitudeDegrees,
    metersToLongitudeDegrees,
} from './spatial';

/**
 * Calculate the three vertices of an equilateral triangle given center and radius
 */
export const getTrianglePoints = (center: Position, radius: number): Position[] => {
    // Top vertex
    const lat1 = center.lat + metersToLatitudeDegrees(radius);
    const lng1 = center.lng;

    // Bottom-right vertex (120 degrees from top)
    const brAngle = 120 * Math.PI / 180;
    const lat2 = center.lat + metersToLatitudeDegrees(radius * Math.cos(brAngle));
    const lng2 = center.lng + metersToLongitudeDegrees(radius * Math.sin(brAngle), center.lat);

    // Bottom-left vertex (240 degrees from top)
    const blAngle = 240 * Math.PI / 180;
    const lat3 = center.lat + metersToLatitudeDegrees(radius * Math.cos(blAngle));
    const lng3 = center.lng + metersToLongitudeDegrees(radius * Math.sin(blAngle), center.lat);

    return [
        { lat: lat1, lng: lng1 },
        { lat: lat2, lng: lng2 },
        { lat: lat3, lng: lng3 },
    ];
};

/**
 * Calculate distance between two positions in meters
 */
export const calculateDistance = (from: Position, to: Position): number => {
    return haversineDistance(from, to);
};
