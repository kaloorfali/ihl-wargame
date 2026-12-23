import React from 'react';
import type {
    ColorMode,
    FactionDefinition,
    MapTheme,
    ScenarioState,
    Selection,
    UiTheme,
    UnitDefinition,
} from '../types';
import InfoPanel from './InfoPanel';

interface AudienceInfoPanelProps {
    currentState: ScenarioState;
    selection: Selection;
    colorMode: ColorMode;
    mapTheme: MapTheme;
    unitDefinitions: UnitDefinition[];
    factions: FactionDefinition[];
    uiTheme: UiTheme;
}

const noop = () => {};

const AudienceInfoPanel: React.FC<AudienceInfoPanelProps> = ({
    currentState,
    selection,
    colorMode,
    mapTheme,
    unitDefinitions,
    factions,
    uiTheme,
}) => (
    <InfoPanel
        currentState={currentState}
        selection={selection}
        onUpdateState={noop}
        onUpdateNotes={noop}
        onUpdateOperationalNotes={noop}
        onUpdateROE={noop}
        colorMode={colorMode}
        mapTheme={mapTheme}
        unitDefinitions={unitDefinitions}
        factions={factions}
        uiTheme={uiTheme}
        lintResults={[]}
        readOnly={true}
    />
);

export default React.memo(AudienceInfoPanel);
