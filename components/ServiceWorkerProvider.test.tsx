import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';

const { registerServiceWorker } = vi.hoisted(() => ({ registerServiceWorker: vi.fn() }));

vi.mock('../utils/serviceWorker', () => ({ registerServiceWorker, notifyAuthStateChange: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

import ServiceWorkerProvider from './ServiceWorkerProvider';

let mounts = 0;
function App() {
    const [id] = useState(() => { mounts += 1; return mounts; });
    return <div>app {id}</div>;
}

it('keeps the app and its unsaved state when a new version is announced', () => {
    render(<ServiceWorkerProvider><App /></ServiceWorkerProvider>);
    act(() => registerServiceWorker.mock.calls[0][0].onUpdate());

    expect(screen.getByText('A new version is available')).toBeInTheDocument();
    expect(screen.getByText('app 1')).toBeInTheDocument();
});
