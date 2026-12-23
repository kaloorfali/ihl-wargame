import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { INITIAL_STATE } from '../../constants';
import MapItemContextMenu from './MapItemContextMenu';

describe('MapItemContextMenu', () => {
    it('resizes image overlays from the context menu', () => {
        const onResizeImage = vi.fn();

        render(
            <MapItemContextMenu
                contextMenu={{
                    x: 10,
                    y: 20,
                    targetId: 'image-1',
                    targetType: 'IMAGE',
                    view: 'MENU',
                }}
                selection={null}
                state={{
                    ...INITIAL_STATE,
                    mapImages: [{
                        id: 'image-1',
                        url: 'data:image/png;base64,iVBORw0KGgo=',
                        bounds: [[0, 0], [1, 1]],
                        opacity: 1,
                        locked: true,
                    }],
                }}
                isPresenter
                colorPickerOpen={null}
                onSetColorPickerOpen={vi.fn()}
                onSetContextMenu={vi.fn()}
                onDeleteSelection={vi.fn()}
                onDeleteTarget={vi.fn()}
                onSaveLabel={vi.fn()}
                onAddText={vi.fn()}
                onEnterPendingLink={vi.fn()}
                onUpdateZoneColor={vi.fn()}
                onToggleImageLock={vi.fn()}
                onUpdateImageOpacity={vi.fn()}
                onResizeImage={onResizeImage}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /smaller/i }));
        fireEvent.click(screen.getByRole('button', { name: /bigger/i }));

        expect(onResizeImage).toHaveBeenCalledTimes(2);
        expect(onResizeImage.mock.calls[0][0]).toBe('image-1');
        expect(onResizeImage.mock.calls[0][1]).toBeCloseTo(1 / 1.15);
        expect(onResizeImage.mock.calls[1]).toEqual(['image-1', 1.15]);
    });
});
