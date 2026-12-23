// Overpass API Settings
export const OVERPASS_CONFIG = {
    defaultTimeoutSec: 10,     // Default query timeout in seconds
    enhancedTimeoutSec: 15,    // Enhanced query timeout for geometry queries
    maxResults: 20,            // Max results for standard protected site queries
    maxResultsEnhanced: 30,    // Max results for enhanced protected site queries
} as const;
