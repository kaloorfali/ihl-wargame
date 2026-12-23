import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SettingsModal from './SettingsModal';

function renderSettingsModal() {
    return render(
        <SettingsModal
            isOpen={true}
            onClose={vi.fn()}
            colorMode="STANDARD"
            setColorMode={vi.fn()}
            uiTheme="DARK"
            setUiTheme={vi.fn()}
            uiScale={100}
            setUiScale={vi.fn()}
            mapTerrainDemProvider="MAPTERHORN"
            setMapTerrainDemProvider={vi.fn()}
        />
    );
}

describe('SettingsModal', () => {
    it('shows the renamed color accessibility section and updated options', () => {
        renderSettingsModal();

        expect(screen.queryByText('Map Engine')).not.toBeInTheDocument();
        expect(screen.queryByText('Map Background')).not.toBeInTheDocument();
        expect(screen.getByText('Interface Theme')).toBeInTheDocument();
        expect(screen.getByText('UI Scale')).toBeInTheDocument();
        expect(screen.getByText('Map Terrain')).toBeInTheDocument();
        expect(screen.getByLabelText('Elevation Source')).toBeInTheDocument();
        expect(screen.getByText('Color Accessibility')).toBeInTheDocument();
        expect(screen.getByText('Default')).toBeInTheDocument();
        expect(screen.getByText('High Contrast')).toBeInTheDocument();
        expect(screen.queryByText('Symbology Standard')).not.toBeInTheDocument();
    });
});
