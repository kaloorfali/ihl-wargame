import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ConnectAIModal from './ConnectAIModal';

function mockHealth(ok = true) {
    const fetchMock = vi.fn(async () => ({ ok })) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

describe('ConnectAIModal', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('shows only Claude and ChatGPT connection paths', async () => {
        mockHealth();

        render(<ConnectAIModal isOpen onClose={vi.fn()} uiTheme="DARK" />);

        const clientTabs = screen.getByText('Step 2 - Paste it into your AI').closest('div')?.nextElementSibling;
        expect(clientTabs).not.toBeNull();
        expect(within(clientTabs as HTMLElement).getByRole('button', { name: 'Claude' })).toBeInTheDocument();
        expect(within(clientTabs as HTMLElement).getByRole('button', { name: 'ChatGPT' })).toBeInTheDocument();
        expect(within(clientTabs as HTMLElement).queryByRole('button', { name: 'Cursor' })).not.toBeInTheDocument();
        expect(within(clientTabs as HTMLElement).queryByRole('button', { name: /other/i })).not.toBeInTheDocument();

        expect(screen.getByText(/Let Claude or ChatGPT edit your IHL cloud saves directly/i)).toBeInTheDocument();
        await waitFor(() => expect(screen.getByText('Server is online')).toBeInTheDocument());
    });

    it('switches to ChatGPT instructions without exposing generic MCP JSON', async () => {
        mockHealth();

        render(<ConnectAIModal isOpen onClose={vi.fn()} uiTheme="LIGHT" />);

        fireEvent.click(screen.getByRole('button', { name: 'ChatGPT' }));

        expect(screen.getByText(/Open ChatGPT, then Settings, then Connectors/i)).toBeInTheDocument();
        expect(screen.queryByText(/mcpServers/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Cursor/i)).not.toBeInTheDocument();
        await waitFor(() => expect(screen.getByText('Server is online')).toBeInTheDocument());
    });
});
