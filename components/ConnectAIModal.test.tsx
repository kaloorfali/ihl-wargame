import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ConnectAIModal from './ConnectAIModal';

const installation = vi.hoisted(() => ({ hasAccounts: true }));
vi.mock('../lib/supabase', () => ({
    get isSupabaseConfigured() { return installation.hasAccounts; },
}));

function mockHealth(ok = true) {
    const fetchMock = vi.fn(async () => ({ ok })) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

describe('ConnectAIModal', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        installation.hasAccounts = true;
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

        expect(screen.getByText(/Let Claude or ChatGPT work with your cloud saves/i)).toBeInTheDocument();
        await waitFor(() => expect(screen.getByText('Server is online')).toBeInTheDocument());
    });

    it('links to the page where AI clients are disconnected', async () => {
        mockHealth();
        render(<ConnectAIModal isOpen onClose={vi.fn()} uiTheme="DARK" />);

        expect(screen.getByRole('link', { name: /disconnect your AI clients/ })).toHaveAttribute('href', 'http://localhost:7001/connections');
        await waitFor(() => expect(screen.getByText('Server is online')).toBeInTheDocument());
    });

    it('explains the local server when the installation has no accounts', () => {
        installation.hasAccounts = false;
        const fetchMock = mockHealth();
        render(<ConnectAIModal isOpen onClose={vi.fn()} uiTheme="DARK" />);

        expect(screen.getByText('npm run mcp:build')).toBeInTheDocument();
        expect(screen.queryByText(/cloud saves:/)).not.toBeInTheDocument();
        expect(fetchMock).not.toHaveBeenCalled();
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
