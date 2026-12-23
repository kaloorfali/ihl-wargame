/**
 * Deletion Permissions System
 * Manages which users can delete which items based on ownership
 */

import { MapItemOwnership } from './ownership';

export interface DeletionPermissionCheck {
    canDelete: boolean;
    reason?: string;
}

/**
 * Check if a user can delete a specific map item
 *
 * Permission Rules:
 * 1. Forced view blocks ALL deletions
 * 2. Presenters can delete EVERYTHING
 * 3. Legacy items (no ownership) - only presenter can delete
 * 4. Presenter-created items - only presenter can delete
 * 5. Viewers can only delete their own items
 * 6. Viewers cannot delete other viewers' items
 *
 * @param item - The map item to check (must have ownership fields)
 * @param currentViewerId - The current viewer's ID (undefined for presenter-only)
 * @param isPresenter - Whether the current user is the presenter
 * @param isForcedView - Whether we're in forced view mode
 * @returns Permission check result with canDelete flag and reason if denied
 */
export function canDeleteMapItem(
    item: MapItemOwnership,
    currentViewerId: string | undefined,
    isPresenter: boolean,
    isForcedView: boolean
): DeletionPermissionCheck {
    // Rule 1: Forced view blocks ALL deletions
    if (isForcedView) {
        return {
            canDelete: false,
            reason: 'Cannot delete in forced view mode'
        };
    }

    // Rule 2: Presenters can delete EVERYTHING
    if (isPresenter) {
        return { canDelete: true };
    }

    // Rule 3: Legacy items (no ownership) - only presenter can delete
    if (!item.createdByViewerId && !item.isPresenterCreated) {
        return {
            canDelete: false,
            reason: 'Cannot delete legacy items'
        };
    }

    // Rule 4: Presenter-created items - only presenter can delete
    if (item.isPresenterCreated) {
        return {
            canDelete: false,
            reason: 'Cannot delete presenter-created items'
        };
    }

    // Rule 5: Viewers can only delete their own items
    if (item.createdByViewerId === currentViewerId) {
        return { canDelete: true };
    }

    // Rule 6: Cannot delete other viewers' items
    return {
        canDelete: false,
        reason: `Cannot delete items created by ${item.createdByViewerName || 'another viewer'}`
    };
}

/**
 * Filter a list of items to only those the current user can delete
 *
 * @param items - Array of items to filter
 * @param currentViewerId - The current viewer's ID
 * @param isPresenter - Whether the current user is the presenter
 * @param isForcedView - Whether we're in forced view mode
 * @returns Filtered array containing only deletable items
 */
export function filterDeletableItems<T extends MapItemOwnership>(
    items: T[],
    currentViewerId: string | undefined,
    isPresenter: boolean,
    isForcedView: boolean
): T[] {
    return items.filter(item =>
        canDeleteMapItem(item, currentViewerId, isPresenter, isForcedView).canDelete
    );
}
