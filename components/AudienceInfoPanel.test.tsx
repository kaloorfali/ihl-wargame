import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AudienceInfoPanel from './AudienceInfoPanel';
import { DEFAULT_FACTIONS, DEFAULT_UNIT_DEFINITIONS, INITIAL_STATE } from '../constants';
import type { Selection } from '../types';
import { getSelectedTypes, getSelectionIds, setSingleSelection } from '../utils/selection';

vi.mock('./InfoPanel', () => ({
    default: (props: {
        selection: Selection;
        readOnly?: boolean;
        lintResults?: unknown[];
        onUpdateState: () => void;
        onUpdateNotes: () => void;
        onUpdateOperationalNotes: () => void;
        onUpdateROE: () => void;
    }) => (
        <div>
            <div data-testid="selection-prop">
                {props.selection
                    ? `${getSelectedTypes(props.selection).join('|')}:${getSelectionIds(props.selection).join(',')}`
                    : 'none'}
            </div>
            <div data-testid="readonly-prop">{String(props.readOnly)}</div>
            <div data-testid="lint-count">{props.lintResults?.length ?? 0}</div>
            <button type="button" onClick={props.onUpdateState}>noop state</button>
            <button type="button" onClick={props.onUpdateNotes}>noop notes</button>
            <button type="button" onClick={props.onUpdateOperationalNotes}>noop opnotes</button>
            <button type="button" onClick={props.onUpdateROE}>noop roe</button>
        </div>
    ),
}));

describe('AudienceInfoPanel', () => {
    it('passes live selection into InfoPanel while keeping the audience panel read-only', () => {
        render(
            <AudienceInfoPanel
                currentState={INITIAL_STATE}
                selection={setSingleSelection('UNIT', ['unit-1'])}
                colorMode="STANDARD"
                mapTheme="DARK"
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                factions={DEFAULT_FACTIONS}
                uiTheme="DARK"
            />
        );

        expect(screen.getByTestId('selection-prop')).toHaveTextContent('UNIT:unit-1');
        expect(screen.getByTestId('readonly-prop')).toHaveTextContent('true');
        expect(screen.getByTestId('lint-count')).toHaveTextContent('0');
    });
});
