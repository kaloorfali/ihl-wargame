import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ConnectAIModal from './ConnectAIModal';

describe('ConnectAIModal', () => {
    it('explains the local server, and closes with Escape', () => {
        const onClose = vi.fn();
        render(<ConnectAIModal isOpen onClose={onClose} uiTheme="DARK" />);

        expect(screen.getByText(/npm run mcp:build/)).toBeInTheDocument();
        expect(screen.getByText(/claude mcp add ihl-wargame/)).toBeInTheDocument();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('shows nothing while closed', () => {
        render(<ConnectAIModal isOpen={false} onClose={vi.fn()} uiTheme="LIGHT" />);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
});
