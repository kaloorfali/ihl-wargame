/**
 * Ownership and Creator Utilities
 * Manages ownership context for map items (units, arrows, zones, etc.)
 */

export interface OwnershipContext {
    viewerId?: string;
    viewerName?: string;
    isPresenter: boolean;
}

export interface MapItemOwnership {
    createdByViewerId?: string;      // Viewer who created this
    createdByViewerName?: string;    // Display name (cached)
    isPresenterCreated?: boolean;    // True if presenter created
    createdAt?: number;              // Timestamp
}

/**
 * Create ownership fields for a newly created map item
 * @param context - The ownership context (viewer ID, name, presenter status)
 * @returns Ownership fields to add to the item
 */
export function createOwnershipFields(context: OwnershipContext): MapItemOwnership {
    if (context.isPresenter) {
        return {
            isPresenterCreated: true,
            createdAt: Date.now()
        };
    }

    return {
        createdByViewerId: context.viewerId,
        createdByViewerName: context.viewerName,
        isPresenterCreated: false,
        createdAt: Date.now()
    };
}
